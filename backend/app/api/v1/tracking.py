"""Live India Tracking, GPS Hardware Ingestion, Simulation Step, and WebSocket Stream."""

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session

from app.core.database import SessionLocal, get_db
from app.core.security import get_current_user
from app.models import GPSTelemetryLog, Shipment, User, Vehicle
from app.schemas.domain import GPSIngestPayload
from app.services.india_geo import INDIA_BOUNDS, INDIA_CITIES, validate_india_coordinates
from app.services.telemetry_sim import step_simulated_telemetry
from app.websockets.manager import ws_manager

router = APIRouter(prefix="/tracking", tags=["Live Tracking & GPS"])


@router.get("/live")
def get_live_fleet_positions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    vehicles = db.query(Vehicle).all()
    shipments = db.query(Shipment).filter(Shipment.status.in_(["Assigned", "In Transit", "Delayed"])).all()
    shipment_by_vehicle = {s.vehicle_id: s for s in shipments if s.vehicle_id}

    markers = []
    for v in vehicles:
        active_ship = shipment_by_vehicle.get(v.id)
        markers.append({
            "vehicle_id": v.id,
            "vehicle_code": v.vehicle_code,
            "registration_number": v.registration_number,
            "vehicle_type": v.vehicle_type,
            "status": v.current_status,
            "driver_name": v.assigned_driver.full_name if v.assigned_driver else "Unassigned",
            "city": v.current_city,
            "state": v.current_state,
            "lat": v.current_lat,
            "lng": v.current_lng,
            "speed_kmph": v.current_speed_kmph,
            "fuel_level_pct": v.current_fuel_level_pct,
            "telemetry_source": v.telemetry_source,
            "last_telemetry_at": v.last_telemetry_at.isoformat() if v.last_telemetry_at else None,
            "active_shipment": {
                "id": active_ship.id,
                "tracking_number": active_ship.tracking_number,
                "pickup_city": active_ship.pickup_city,
                "pickup_lat": active_ship.pickup_lat,
                "pickup_lng": active_ship.pickup_lng,
                "delivery_city": active_ship.delivery_city,
                "delivery_lat": active_ship.delivery_lat,
                "delivery_lng": active_ship.delivery_lng,
                "status": active_ship.status,
                "progress_pct": active_ship.progress_pct,
                "eta": active_ship.eta.isoformat() if active_ship.eta else None,
            }
            if active_ship
            else None,
        })

    return {
        "bounds": INDIA_BOUNDS,
        "hubs": list(INDIA_CITIES.values()),
        "vehicles": markers,
        "data_transparency_notice": "Vehicles tagged SIMULATED_DEMO use deterministic corridor simulation; HARDWARE_GPS_API reflects external GPS device pings.",
    }


@router.post("/gps-ingest")
async def ingest_gps_ping(
    payload: GPSIngestPayload,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Ingest live GPS telemetry ping (strictly validated within India's geographic bounds)."""
    validate_india_coordinates(payload.lat, payload.lng, "GPS telemetry")
    vehicle = db.query(Vehicle).filter(Vehicle.id == payload.vehicle_id).first()
    if not vehicle:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail="Vehicle not found.")

    now = datetime.now(timezone.utc)
    vehicle.current_lat = payload.lat
    vehicle.current_lng = payload.lng
    vehicle.current_speed_kmph = payload.speed_kmph
    if payload.fuel_level_pct is not None:
        vehicle.current_fuel_level_pct = payload.fuel_level_pct
    vehicle.telemetry_source = payload.source
    vehicle.last_telemetry_at = now

    log = GPSTelemetryLog(
        vehicle_id=vehicle.id,
        lat=payload.lat,
        lng=payload.lng,
        speed_kmph=payload.speed_kmph,
        heading_deg=payload.heading_deg,
        fuel_level_pct=vehicle.current_fuel_level_pct,
        source=payload.source,
        recorded_at=now,
    )
    db.add(log)
    db.commit()

    event_payload = {
        "event": "telemetry_update",
        "data": [
            {
                "vehicle_id": vehicle.id,
                "vehicle_code": vehicle.vehicle_code,
                "lat": payload.lat,
                "lng": payload.lng,
                "speed_kmph": payload.speed_kmph,
                "telemetry_source": payload.source,
                "timestamp": now.isoformat(),
            }
        ],
    }
    await ws_manager.broadcast_tracking(event_payload)
    return {"status": "ingested", "vehicle_code": vehicle.vehicle_code, "source": payload.source}


@router.post("/simulate-step")
async def trigger_simulation_step(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Advance simulated India corridor vehicles and broadcast over WebSocket."""
    updates = step_simulated_telemetry(db)
    if updates:
        await ws_manager.broadcast_tracking({"event": "telemetry_update", "data": updates})
    return {"updated_count": len(updates), "updates": updates, "mode": "SIMULATED_DEMO"}


@router.websocket("/ws/live")
async def websocket_live_tracking(websocket: WebSocket):
    await ws_manager.connect_tracking(websocket)
    try:
        db = SessionLocal()
        try:
            vehicles = db.query(Vehicle).all()
            await websocket.send_json({
                "event": "snapshot",
                "data": [
                    {
                        "vehicle_id": v.id,
                        "vehicle_code": v.vehicle_code,
                        "lat": v.current_lat,
                        "lng": v.current_lng,
                        "speed_kmph": v.current_speed_kmph,
                        "telemetry_source": v.telemetry_source,
                    }
                    for v in vehicles
                ],
            })
        finally:
            db.close()

        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_json({"event": "pong"})
    except WebSocketDisconnect:
        ws_manager.disconnect_tracking(websocket)


@router.websocket("/ws/alerts")
async def websocket_alerts(websocket: WebSocket):
    await ws_manager.connect_alerts(websocket)
    try:
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_json({"event": "pong"})
    except WebSocketDisconnect:
        ws_manager.disconnect_alerts(websocket)
