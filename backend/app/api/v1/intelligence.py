"""Additional Intelligence Module: Explainable AI Insights & Operational Recommendations."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models import Driver, FuelLog, MaintenanceRecord, Shipment, User, Vehicle
from app.services.ai_engine import (
    generate_fuel_insights,
    generate_operational_recommendations,
    predict_shipment_delay,
    predict_vehicle_maintenance,
)

router = APIRouter(prefix="/intelligence", tags=["AI Operational Intelligence"])


@router.get("/overview")
def intelligence_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    vehicles = db.query(Vehicle).all()
    shipments = db.query(Shipment).all()
    drivers = db.query(Driver).all()
    fuel_logs = db.query(FuelLog).all()
    maint_records = db.query(MaintenanceRecord).all()

    maint_predictions = [
        predict_vehicle_maintenance(
            v,
            [f for f in fuel_logs if f.vehicle_id == v.id],
            [m for m in maint_records if m.vehicle_id == v.id],
        )
        for v in vehicles
    ]
    maint_predictions.sort(key=lambda x: x["risk_score"], reverse=True)

    vehicle_map = {v.id: v for v in vehicles}
    delay_predictions = [
        predict_shipment_delay(s, vehicle_map.get(s.vehicle_id))
        for s in shipments
        if s.status in ("Created", "Assigned", "In Transit", "Delayed")
    ]
    delay_predictions.sort(key=lambda x: x["delay_probability_pct"], reverse=True)

    fuel_insights = generate_fuel_insights(vehicles, fuel_logs)
    recommendations = generate_operational_recommendations(vehicles, shipments, drivers, maint_predictions)

    return {
        "disclaimer": "AI predictions are computed using explainable heuristics over operational logs & simulated/connected telemetry. Treat as advisory insights.",
        "predictive_maintenance": maint_predictions,
        "delay_predictions": delay_predictions,
        "fuel_efficiency_insights": fuel_insights,
        "operational_recommendations": recommendations,
    }
