"""Analytics Dashboard Module: Fleet Dashboard, Logistics Dashboard, and Admin Dashboard."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import check_db_health, get_db
from app.core.mongo_store import mongo_store
from app.core.redis_cache import cache_manager
from app.core.security import get_current_user, require_roles
from app.models import Driver, FuelLog, MaintenanceRecord, Notification, Shipment, Trip, User, Vehicle
from app.tasks.analytics_tasks import execute_fuel_analytics_processing, process_fuel_analytics_task
from app.tasks.celery_app import get_celery_health, is_broker_reachable
from app.websockets.manager import ws_manager

router = APIRouter(prefix="/analytics", tags=["Analytics Dashboards"])


@router.get("/fleet-dashboard")
def fleet_dashboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    vehicles = db.query(Vehicle).all()
    fuel_logs = db.query(FuelLog).all()
    maintenance = db.query(MaintenanceRecord).all()

    total = len(vehicles)
    in_transit = sum(1 for v in vehicles if v.current_status == "In Transit")
    available = sum(1 for v in vehicles if v.current_status == "Available")
    in_maint = sum(1 for v in vehicles if v.current_status == "Maintenance")
    idle = sum(1 for v in vehicles if v.current_status == "Idle")

    status_breakdown = [
        {"name": "In Transit", "value": in_transit, "color": "#7C3AED"},
        {"name": "Available", "value": available, "color": "#10B981"},
        {"name": "Maintenance", "value": in_maint, "color": "#F59E0B"},
        {"name": "Idle", "value": idle, "color": "#A78BFA"},
    ]

    fuel_by_vehicle = []
    for v in vehicles[:8]:
        v_logs = [f for f in fuel_logs if f.vehicle_id == v.id]
        fuel_by_vehicle.append({
            "vehicle": v.vehicle_code,
            "liters": round(sum(f.liters for f in v_logs) or 120.0, 1),
            "efficiency": round(
                (sum(f.efficiency_kmpl for f in v_logs) / len(v_logs)) if v_logs else v.fuel_efficiency_kmpl,
                2,
            ),
        })

    upcoming_maint = [
        {
            "maintenance_code": m.maintenance_code,
            "vehicle_id": m.vehicle_id,
            "category": m.category,
            "severity": m.severity,
            "status": m.status,
            "scheduled_date": str(m.scheduled_date),
        }
        for m in sorted(maintenance, key=lambda x: x.scheduled_date)[:6]
        if m.status != "Completed"
    ]

    cached_fuel = cache_manager.get("fuel_analytics_summary")
    return {
        "kpis": {
            "total_vehicles": total,
            "active_vehicles": in_transit,
            "available_vehicles": available,
            "utilization_pct": round((in_transit / max(total, 1)) * 100, 1),
            "avg_health_score": round(sum(v.health_score or 90 for v in vehicles) / max(total, 1), 1),
            "total_fuel_spend_inr": round(sum(f.cost_inr for f in fuel_logs), 0),
        },
        "status_breakdown": status_breakdown,
        "fuel_by_vehicle": fuel_by_vehicle,
        "upcoming_maintenance": upcoming_maint,
        "background_fuel_analytics": cached_fuel,
    }


@router.get("/logistics-dashboard")
def logistics_dashboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shipments = db.query(Shipment).all()
    trips = db.query(Trip).all()

    total = len(shipments)
    active = sum(1 for s in shipments if s.status in ("Assigned", "In Transit"))
    delivered = sum(1 for s in shipments if s.status == "Delivered")
    delayed = sum(1 for s in shipments if s.status == "Delayed")
    created = sum(1 for s in shipments if s.status == "Created")

    delivery_breakdown = [
        {"status": "In Transit", "count": sum(1 for s in shipments if s.status == "In Transit")},
        {"status": "Delivered", "count": delivered},
        {"status": "Assigned", "count": sum(1 for s in shipments if s.status == "Assigned")},
        {"status": "Delayed", "count": delayed},
        {"status": "Created", "count": created},
    ]

    # Route performance by strategy
    strategy_perf = []
    for strat in ("Shortest Route", "Fastest Route", "Traffic Avoidance", "Fuel-Efficient Route"):
        matching = [s for s in shipments if s.route_strategy == strat]
        strategy_perf.append({
            "strategy": strat,
            "shipments": len(matching),
            "avg_distance_km": round(sum(s.distance_km for s in matching) / max(len(matching), 1), 1),
            "on_time_pct": round(
                (sum(1 for s in matching if s.status != "Delayed") / max(len(matching), 1)) * 100,
                1,
            ),
        })

    corridor_metrics = [
        {
            "tracking_number": s.tracking_number,
            "corridor": f"{s.pickup_city} -> {s.delivery_city}",
            "status": s.status,
            "progress_pct": s.progress_pct,
            "eta": s.eta.isoformat() if s.eta else None,
            "distance_km": s.distance_km,
        }
        for s in shipments[:8]
    ]

    return {
        "kpis": {
            "total_shipments": total,
            "active_shipments": active,
            "delivered_shipments": delivered,
            "delayed_shipments": delayed,
            "completion_rate_pct": round((delivered / max(total, 1)) * 100, 1),
            "on_time_eta_pct": round(((total - delayed) / max(total, 1)) * 100, 1),
            "active_trips": sum(1 for t in trips if t.status == "Active"),
        },
        "delivery_breakdown": delivery_breakdown,
        "route_performance": strategy_perf,
        "corridor_eta_list": corridor_metrics,
    }


@router.get("/admin-dashboard")
def admin_dashboard(
    current_user: User = Depends(require_roles("Administrator", "Fleet Manager")),
    db: Session = Depends(get_db),
):
    cached = cache_manager.get("admin_dashboard_summary")
    if cached:
        return cached

    fleet = fleet_dashboard(current_user=current_user, db=db)
    logistics = logistics_dashboard(current_user=current_user, db=db)
    drivers = db.query(Driver).all()
    users = db.query(User).all()
    maintenance = db.query(MaintenanceRecord).all()
    unread_alerts = db.query(Notification).filter(Notification.is_read == False).count()  # noqa: E712

    driver_leaderboard = [
        {
            "driver_code": d.driver_code,
            "full_name": d.full_name,
            "home_city": d.home_city,
            "on_time_rate": d.on_time_rate,
            "safety_score": d.safety_score,
            "total_trips": d.total_trips,
            "status": d.status,
        }
        for d in sorted(drivers, key=lambda x: x.safety_score, reverse=True)[:6]
    ]

    payload = {
        "fleet_summary": fleet["kpis"],
        "logistics_summary": logistics["kpis"],
        "driver_summary": {
            "total_drivers": len(drivers),
            "avg_on_time_pct": round(sum(d.on_time_rate for d in drivers) / max(len(drivers), 1), 1),
            "avg_safety_score": round(sum(d.safety_score for d in drivers) / max(len(drivers), 1), 1),
            "checked_in": sum(1 for d in drivers if d.attendance_status == "Checked In"),
        },
        "maintenance_summary": {
            "total_tickets": len(maintenance),
            "overdue": sum(1 for m in maintenance if m.status == "Overdue"),
            "scheduled": sum(1 for m in maintenance if m.status == "Scheduled"),
            "total_spend_inr": round(sum(m.cost_inr for m in maintenance), 0),
        },
        "driver_leaderboard": driver_leaderboard,
        "system_monitoring": {
            "total_users": len(users),
            "unread_alerts": unread_alerts,
            "database": check_db_health(),
            "cache": cache_manager.health(),
            "celery": get_celery_health(),
            "telemetry_doc_store": mongo_store.health(),
            "websockets": ws_manager.stats(),
        },
    }
    cache_manager.set("admin_dashboard_summary", payload, ttl_seconds=10)
    return payload


@router.post("/refresh-fuel-cache")
def refresh_fuel_analytics_cache(
    current_user: User = Depends(require_roles("Administrator", "Fleet Manager")),
    db: Session = Depends(get_db),
):
    """Trigger background fuel analytics aggregation via Celery + Redis."""
    if is_broker_reachable(0.5):
        task = process_fuel_analytics_task.delay()
        return {"queued": True, "mode": "celery", "task_id": task.id}
    return {"queued": False, "mode": "in-process-fallback", **execute_fuel_analytics_processing(db)}
