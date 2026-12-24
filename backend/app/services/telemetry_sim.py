"""Simulated India highway telemetry step engine (explicitly tagged SIMULATED_DEMO)."""

from datetime import datetime, timezone
from sqlalchemy.orm import Session
from app.core.mongo_store import mongo_store
from app.models import GPSTelemetryLog, Shipment, Vehicle
from app.services.india_geo import INDIA_CITIES, is_within_india


def step_simulated_telemetry(db: Session) -> list:
    """Advance active 'In Transit' vehicles smoothly toward their destination inside India."""
    active_shipments = (
        db.query(Shipment)
        .filter(Shipment.status.in_(["In Transit", "Delayed"]), Shipment.vehicle_id.isnot(None))
        .all()
    )
    updates = []
    now = datetime.now(timezone.utc)

    for shipment in active_shipments:
        vehicle = db.query(Vehicle).filter(Vehicle.id == shipment.vehicle_id).first()
        if not vehicle or vehicle.telemetry_source == "HARDWARE_GPS_API":
            continue

        # Move progress forward gently (+2.5% per simulation tick, looping gently at 96% unless marked delivered)
        next_progress = min(96.0, (shipment.progress_pct or 10.0) + 2.5)
        if shipment.progress_pct >= 96.0:
            next_progress = 15.0  # Keep continuous demo corridor loop unless user explicitly marks Delivered

        ratio = next_progress / 100.0
        new_lat = round(shipment.pickup_lat + (shipment.delivery_lat - shipment.pickup_lat) * ratio, 5)
        new_lng = round(shipment.pickup_lng + (shipment.delivery_lng - shipment.pickup_lng) * ratio, 5)

        if not is_within_india(new_lat, new_lng):
            continue

        speed = 58.0 if shipment.status == "In Transit" else 24.0
        vehicle.current_lat = new_lat
        vehicle.current_lng = new_lng
        vehicle.current_speed_kmph = speed
        vehicle.odometer_km = round((vehicle.odometer_km or 0.0) + 4.2, 1)
        vehicle.current_fuel_level_pct = max(14.0, round((vehicle.current_fuel_level_pct or 80.0) - 0.3, 1))
        vehicle.telemetry_source = "SIMULATED_DEMO"
        vehicle.last_telemetry_at = now
        shipment.progress_pct = round(next_progress, 1)

        log = GPSTelemetryLog(
            vehicle_id=vehicle.id,
            lat=new_lat,
            lng=new_lng,
            speed_kmph=speed,
            heading_deg=45.0,
            fuel_level_pct=vehicle.current_fuel_level_pct,
            source="SIMULATED_DEMO",
            recorded_at=now,
        )
        db.add(log)
        mongo_store.log_telemetry_event({
            "vehicle_id": vehicle.id,
            "vehicle_code": vehicle.vehicle_code,
            "lat": new_lat,
            "lng": new_lng,
            "speed_kmph": speed,
            "source": "SIMULATED_DEMO",
        })

        updates.append({
            "vehicle_id": vehicle.id,
            "vehicle_code": vehicle.vehicle_code,
            "registration_number": vehicle.registration_number,
            "lat": new_lat,
            "lng": new_lng,
            "speed_kmph": speed,
            "fuel_level_pct": vehicle.current_fuel_level_pct,
            "shipment_tracking": shipment.tracking_number,
            "progress_pct": shipment.progress_pct,
            "telemetry_source": "SIMULATED_DEMO",
            "timestamp": now.isoformat(),
        })

    if updates:
        db.commit()
    return updates
