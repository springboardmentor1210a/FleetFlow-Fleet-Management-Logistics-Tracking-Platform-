"""Route Optimization Module: India Hub Directory, Multi-Strategy Routing & Recalculation."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models import RoutePlan, Shipment, User
from app.schemas.domain import RouteOptimizeRequest
from app.services.india_geo import INDIA_BOUNDS, list_india_cities
from app.services.notification_service import create_notification
from app.services.route_optimizer import optimize_india_route

router = APIRouter(prefix="/routes", tags=["Route Optimization"])


@router.get("/india-cities")
def get_india_cities():
    """Return supported Indian logistics hubs and strict India geographical boundary."""
    return {
        "bounds": INDIA_BOUNDS,
        "cities": list_india_cities(),
    }


@router.post("/optimize")
def optimize_route(
    payload: RouteOptimizeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    result = optimize_india_route(
        origin_city=payload.origin_city,
        destination_city=payload.destination_city,
        origin_lat=payload.origin_lat,
        origin_lng=payload.origin_lng,
        dest_lat=payload.dest_lat,
        dest_lng=payload.dest_lng,
        preferred_strategy=payload.preferred_strategy,
        fuel_efficiency_kmpl=payload.fuel_efficiency_kmpl,
        traffic_multiplier=payload.traffic_multiplier,
    )

    if payload.save_plan:
        rec = result["recommended"]
        plan = RoutePlan(
            origin_city=result["origin"]["city"],
            destination_city=result["destination"]["city"],
            selected_strategy=rec["strategy"],
            distance_km=rec["distance_km"],
            duration_min=rec["duration_min"],
            fuel_liters_est=rec["fuel_liters_est"],
            fuel_cost_inr_est=rec["fuel_cost_inr_est"],
            traffic_score=rec["traffic_score"],
            waypoints_json=rec["waypoints"],
            alternatives_json=result["alternatives"],
            created_by_id=current_user.id,
        )
        db.add(plan)
        db.commit()
        db.refresh(plan)
        result["saved_plan_id"] = plan.id

    return result


@router.post("/recalculate/{shipment_id}")
def recalculate_shipment_route(
    shipment_id: int,
    strategy: str = "Traffic Avoidance",
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    shipment = db.query(Shipment).filter(Shipment.id == shipment_id).first()
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found.")

    result = optimize_india_route(
        origin_city=shipment.pickup_city,
        destination_city=shipment.delivery_city,
        preferred_strategy=strategy,
        traffic_multiplier=1.15,
    )
    rec = result["recommended"]
    shipment.route_strategy = rec["strategy"]
    shipment.distance_km = rec["distance_km"]
    db.commit()

    create_notification(
        db,
        category="Route Change",
        title=f"Route Recalculated: {shipment.tracking_number}",
        message=f"Switched to {rec['strategy']} ({rec['distance_km']} km, ~{round(rec['duration_min'] / 60, 1)} hrs).",
        severity="warning",
        channel="Push",
        related_entity_type="shipment",
        related_entity_id=shipment.id,
    )
    return result


@router.get("/plans")
def list_saved_route_plans(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    plans = db.query(RoutePlan).order_by(RoutePlan.created_at.desc()).limit(25).all()
    return {
        "items": [
            {
                "id": p.id,
                "origin_city": p.origin_city,
                "destination_city": p.destination_city,
                "selected_strategy": p.selected_strategy,
                "distance_km": p.distance_km,
                "duration_min": p.duration_min,
                "fuel_liters_est": p.fuel_liters_est,
                "fuel_cost_inr_est": p.fuel_cost_inr_est,
                "traffic_score": p.traffic_score,
                "created_at": p.created_at.isoformat() if p.created_at else None,
            }
            for p in plans
        ]
    }
