"""Background Fuel Analytics Processing Celery Tasks (PostgreSQL + Redis Cache)."""

from datetime import datetime, timedelta, timezone

from app.core.logging_config import celery_logger
from app.core.mongo_store import mongo_store
from app.core.redis_cache import cache_manager
from app.tasks.base import FleetFlowBaseTask
from app.tasks.celery_app import celery_app


def execute_fuel_analytics_processing(db) -> dict:
    """Aggregate fuel logs, compute efficiency drift vs baselines, and cache in Redis."""
    from app.models import FuelLog, Notification, Vehicle
    from app.services.ai_engine import generate_fuel_insights
    from app.services.notification_service import create_notification

    vehicles = db.query(Vehicle).all()
    fuel_logs = db.query(FuelLog).all()

    total_liters = round(sum(f.liters for f in fuel_logs), 2)
    total_cost_inr = round(sum(f.cost_inr for f in fuel_logs), 2)
    avg_cost_per_liter = round(total_cost_inr / total_liters, 2) if total_liters > 0 else 0.0

    ai_fuel = generate_fuel_insights(vehicles, fuel_logs)

    anomalies = [
        v for v in ai_fuel["vehicle_insights"]
        if v["fuel_type"] != "Electric" and v["variance_pct"] < -12.0
    ]

    # Create advisory notification if severe efficiency drift detected recently
    twelve_hours_ago = datetime.now(timezone.utc) - timedelta(hours=12)
    if anomalies:
        existing = (
            db.query(Notification)
            .filter(
                Notification.category == "Fuel Analytics",
                Notification.created_at >= twelve_hours_ago,
            )
            .first()
        )
        if not existing:
            codes = ", ".join(a["vehicle_code"] for a in anomalies[:3])
            create_notification(
                db,
                category="Fuel Analytics",
                title=f"Fuel Efficiency Drift Detected ({len(anomalies)} vehicle(s))",
                message=f"Vehicles running >12% below baseline km/L: {codes}. Inspect tire pressure and route selection.",
                severity="warning",
                channel="Push",
                target_role="Fleet Manager",
            )

    summary = {
        "processed_at": datetime.now(timezone.utc).isoformat(),
        "total_vehicles": len(vehicles),
        "total_fuel_logs": len(fuel_logs),
        "total_liters": total_liters,
        "total_cost_inr": total_cost_inr,
        "avg_cost_per_liter_inr": avg_cost_per_liter,
        "fleet_avg_kmpl": ai_fuel["fleet_avg_kmpl"],
        "estimated_monthly_savings_inr": ai_fuel["estimated_monthly_savings_inr"],
        "anomaly_count": len(anomalies),
        "anomalies": anomalies,
        "vehicle_insights": ai_fuel["vehicle_insights"],
    }

    cache_manager.set("fuel_analytics_summary", summary, ttl_seconds=1800)
    cache_manager.delete("admin_dashboard_summary")

    mongo_store.log_telemetry_event({
        "event_type": "fuel_analytics_batch",
        "total_liters": total_liters,
        "total_cost_inr": total_cost_inr,
        "fleet_avg_kmpl": ai_fuel["fleet_avg_kmpl"],
        "anomaly_count": len(anomalies),
    })

    return {
        "status": "processed",
        "total_fuel_logs": len(fuel_logs),
        "total_liters": total_liters,
        "total_cost_inr": total_cost_inr,
        "fleet_avg_kmpl": ai_fuel["fleet_avg_kmpl"],
        "anomaly_count": len(anomalies),
        "cache_backend": cache_manager.health().get("mode"),
        "processed_at": summary["processed_at"],
    }


@celery_app.task(
    name="fleetflow.process_fuel_analytics",
    base=FleetFlowBaseTask,
    bind=True,
)
def process_fuel_analytics_task(self) -> dict:
    """Periodic Celery Beat task computing fleet fuel consumption & efficiency insights."""
    with self.db_session() as db:
        result = execute_fuel_analytics_processing(db)
        celery_logger.info("Fuel analytics batch completed: %s", result)
        return result
