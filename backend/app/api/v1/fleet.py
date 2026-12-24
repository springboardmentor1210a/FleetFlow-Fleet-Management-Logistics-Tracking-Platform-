"""Fleet Management Module: Vehicles, Driver Assignment, Trips, and Fuel Logs."""

from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user, require_roles
from app.models import Driver, FuelLog, Trip, User, Vehicle
from app.schemas.domain import (
    AssignDriverRequest,
    FuelLogCreate,
    TripCreate,
    VehicleCreate,
    VehicleUpdate,
)
from app.services.india_geo import get_city_info, validate_india_coordinates
from app.services.notification_service import create_notification
from app.services.route_optimizer import optimize_india_route

router = APIRouter(prefix="/fleet", tags=["Fleet Management"])


def _serialize_vehicle(v: Vehicle) -> dict:
    return {
        "id": v.id,
        "vehicle_code": v.vehicle_code,
        "registration_number": v.registration_number,
        "make_model": v.make_model,
        "vehicle_type": v.vehicle_type,
        "capacity_kg": v.capacity_kg,
        "fuel_type": v.fuel_type,
        "fuel_efficiency_kmpl": v.fuel_efficiency_kmpl,
        "current_fuel_level_pct": v.current_fuel_level_pct,
        "odometer_km": v.odometer_km,
        "current_status": v.current_status,
        "assigned_driver_id": v.assigned_driver_id,
        "assigned_driver_name": v.assigned_driver.full_name if v.assigned_driver else None,
        "assigned_driver_code": v.assigned_driver.driver_code if v.assigned_driver else None,
        "current_city": v.current_city,
        "current_state": v.current_state,
        "current_lat": v.current_lat,
        "current_lng": v.current_lng,
        "current_speed_kmph": v.current_speed_kmph,
        "telemetry_source": v.telemetry_source,
        "last_service_date": str(v.last_service_date) if v.last_service_date else None,
        "last_service_odometer_km": v.last_service_odometer_km,
        "health_score": v.health_score,
        "last_telemetry_at": v.last_telemetry_at.isoformat() if v.last_telemetry_at else None,
    }


@router.get("/vehicles")
def list_vehicles(
    status: Optional[str] = None,
    vehicle_type: Optional[str] = None,
    fuel_type: Optional[str] = None,
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Vehicle)
    if status:
        query = query.filter(Vehicle.current_status == status)
    if vehicle_type:
        query = query.filter(Vehicle.vehicle_type == vehicle_type)
    if fuel_type:
        query = query.filter(Vehicle.fuel_type == fuel_type)
    if search:
        like = f"%{search.strip()}%"
        query = query.filter(
            (Vehicle.vehicle_code.ilike(like))
            | (Vehicle.registration_number.ilike(like))
            | (Vehicle.current_city.ilike(like))
            | (Vehicle.make_model.ilike(like))
        )

    total = query.count()
    items = query.order_by(Vehicle.id.desc()).offset((page - 1) * page_size).limit(page_size).all()

    all_vehicles = db.query(Vehicle).all()
    in_transit = sum(1 for v in all_vehicles if v.current_status == "In Transit")
    available = sum(1 for v in all_vehicles if v.current_status == "Available")
    maintenance = sum(1 for v in all_vehicles if v.current_status == "Maintenance")

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "summary": {
            "total_fleet": len(all_vehicles),
            "in_transit": in_transit,
            "available": available,
            "maintenance": maintenance,
            "utilization_rate_pct": round((in_transit / max(len(all_vehicles), 1)) * 100, 1),
        },
        "items": [_serialize_vehicle(v) for v in items],
    }


@router.post("/vehicles", status_code=201)
def register_vehicle(
    payload: VehicleCreate,
    current_user: User = Depends(require_roles("Administrator", "Fleet Manager")),
    db: Session = Depends(get_db),
):
    if db.query(Vehicle).filter(Vehicle.registration_number == payload.registration_number.upper()).first():
        raise HTTPException(status_code=409, detail="Vehicle with this registration number already exists.")

    city_info = get_city_info(payload.current_city)
    lat = payload.current_lat if payload.current_lat is not None else (city_info["lat"] if city_info else 13.0827)
    lng = payload.current_lng if payload.current_lng is not None else (city_info["lng"] if city_info else 80.2707)
    validate_india_coordinates(lat, lng, "Vehicle location")

    state = city_info["state"] if city_info else payload.current_state
    count = db.query(Vehicle).count() + 1
    code = payload.vehicle_code or f"VH-IN-{100 + count}"

    vehicle = Vehicle(
        vehicle_code=code.upper(),
        registration_number=payload.registration_number.upper(),
        make_model=payload.make_model,
        vehicle_type=payload.vehicle_type,
        capacity_kg=payload.capacity_kg,
        fuel_type=payload.fuel_type,
        fuel_efficiency_kmpl=payload.fuel_efficiency_kmpl,
        current_fuel_level_pct=payload.current_fuel_level_pct,
        odometer_km=payload.odometer_km,
        current_city=city_info["city"] if city_info else payload.current_city,
        current_state=state,
        current_lat=lat,
        current_lng=lng,
        telemetry_source="SIMULATED_DEMO",
    )
    db.add(vehicle)
    db.commit()
    db.refresh(vehicle)
    return _serialize_vehicle(vehicle)


@router.patch("/vehicles/{vehicle_id}")
def update_vehicle(
    vehicle_id: int,
    payload: VehicleUpdate,
    current_user: User = Depends(require_roles("Administrator", "Fleet Manager", "Dispatcher")),
    db: Session = Depends(get_db),
):
    vehicle = db.query(Vehicle).filter(Vehicle.id == vehicle_id).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found.")

    if payload.current_status is not None:
        vehicle.current_status = payload.current_status
    if payload.current_city is not None:
        c = get_city_info(payload.current_city)
        vehicle.current_city = c["city"] if c else payload.current_city
        if c:
            vehicle.current_state = c["state"]
            vehicle.current_lat = c["lat"]
            vehicle.current_lng = c["lng"]
    if payload.current_state is not None:
        vehicle.current_state = payload.current_state
    if payload.current_fuel_level_pct is not None:
        vehicle.current_fuel_level_pct = payload.current_fuel_level_pct
    if payload.odometer_km is not None:
        vehicle.odometer_km = payload.odometer_km
    if payload.health_score is not None:
        vehicle.health_score = payload.health_score

    db.commit()
    db.refresh(vehicle)
    return _serialize_vehicle(vehicle)


@router.post("/vehicles/{vehicle_id}/assign-driver")
def assign_driver_to_vehicle(
    vehicle_id: int,
    payload: AssignDriverRequest,
    current_user: User = Depends(require_roles("Administrator", "Fleet Manager", "Dispatcher")),
    db: Session = Depends(get_db),
):
    vehicle = db.query(Vehicle).filter(Vehicle.id == vehicle_id).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found.")

    if payload.driver_id is None:
        vehicle.assigned_driver_id = None
        db.commit()
        db.refresh(vehicle)
        return _serialize_vehicle(vehicle)

    driver = db.query(Driver).filter(Driver.id == payload.driver_id).first()
    if not driver:
        raise HTTPException(status_code=404, detail="Driver not found.")

    # Detach driver from any previous vehicle to preserve 1-to-1 active vehicle assignment
    prev_veh = db.query(Vehicle).filter(Vehicle.assigned_driver_id == driver.id, Vehicle.id != vehicle.id).first()
    if prev_veh:
        prev_veh.assigned_driver_id = None

    vehicle.assigned_driver_id = driver.id
    db.commit()
    db.refresh(vehicle)

    create_notification(
        db,
        category="Driver Assignment",
        title=f"Vehicle Assigned: {vehicle.vehicle_code} -> {driver.full_name}",
        message=f"{driver.full_name} ({driver.driver_code}) assigned to {vehicle.registration_number} in {vehicle.current_city}.",
        severity="info",
        channel="Push",
        target_role="Driver",
        related_entity_type="vehicle",
        related_entity_id=vehicle.id,
    )
    return _serialize_vehicle(vehicle)


@router.delete("/vehicles/{vehicle_id}")
def delete_vehicle(
    vehicle_id: int,
    current_user: User = Depends(require_roles("Administrator")),
    db: Session = Depends(get_db),
):
    vehicle = db.query(Vehicle).filter(Vehicle.id == vehicle_id).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found.")
    db.delete(vehicle)
    db.commit()
    return {"message": f"Vehicle {vehicle.vehicle_code} deleted."}


# --- Trips ---
@router.get("/trips")
def list_trips(
    status: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Trip)
    if status:
        query = query.filter(Trip.status == status)
    trips = query.order_by(Trip.id.desc()).all()
    return {
        "items": [
            {
                "id": t.id,
                "trip_code": t.trip_code,
                "vehicle_id": t.vehicle_id,
                "vehicle_code": t.vehicle.vehicle_code if t.vehicle else None,
                "driver_id": t.driver_id,
                "driver_name": t.driver.full_name if t.driver else None,
                "origin_city": t.origin_city,
                "origin_state": t.origin_state,
                "destination_city": t.destination_city,
                "destination_state": t.destination_state,
                "route_strategy": t.route_strategy,
                "planned_distance_km": t.planned_distance_km,
                "estimated_duration_min": t.estimated_duration_min,
                "traffic_level": t.traffic_level,
                "status": t.status,
                "scheduled_start": t.scheduled_start.isoformat() if t.scheduled_start else None,
            }
            for t in trips
        ]
    }


@router.post("/trips", status_code=201)
def create_trip(
    payload: TripCreate,
    current_user: User = Depends(require_roles("Administrator", "Fleet Manager", "Dispatcher")),
    db: Session = Depends(get_db),
):
    vehicle = db.query(Vehicle).filter(Vehicle.id == payload.vehicle_id).first()
    driver = db.query(Driver).filter(Driver.id == payload.driver_id).first()
    if not vehicle or not driver:
        raise HTTPException(status_code=404, detail="Vehicle or Driver not found.")

    opt = optimize_india_route(
        origin_city=payload.origin_city,
        destination_city=payload.destination_city,
        preferred_strategy=payload.route_strategy,
        fuel_efficiency_kmpl=vehicle.fuel_efficiency_kmpl,
    )
    rec = opt["recommended"]
    count = db.query(Trip).count() + 1

    trip = Trip(
        trip_code=f"TRP-IN-{1000 + count}",
        vehicle_id=vehicle.id,
        driver_id=driver.id,
        origin_city=opt["origin"]["city"],
        origin_state=opt["origin"]["state"],
        origin_lat=opt["origin"]["lat"],
        origin_lng=opt["origin"]["lng"],
        destination_city=opt["destination"]["city"],
        destination_state=opt["destination"]["state"],
        destination_lat=opt["destination"]["lat"],
        destination_lng=opt["destination"]["lng"],
        route_strategy=rec["strategy"],
        planned_distance_km=rec["distance_km"],
        estimated_duration_min=rec["duration_min"],
        traffic_level=rec["traffic_level"],
        status="Active",
        scheduled_start=payload.scheduled_start or datetime.now(timezone.utc),
        actual_start=datetime.now(timezone.utc),
    )
    vehicle.assigned_driver_id = driver.id
    vehicle.current_status = "In Transit"
    driver.status = "On Trip"

    db.add(trip)
    db.commit()
    db.refresh(trip)

    create_notification(
        db,
        category="Driver Assignment",
        title=f"New Trip Scheduled: {trip.trip_code}",
        message=f"{driver.full_name} dispatched on {trip.origin_city} -> {trip.destination_city} ({rec['distance_km']} km).",
        severity="info",
        channel="Push",
        target_role="Driver",
        related_entity_type="trip",
        related_entity_id=trip.id,
    )
    return {
        "id": trip.id,
        "trip_code": trip.trip_code,
        "status": trip.status,
        "planned_distance_km": trip.planned_distance_km,
        "estimated_duration_min": trip.estimated_duration_min,
    }


# --- Fuel Logs ---
@router.get("/fuel-logs")
def list_fuel_logs(
    vehicle_id: Optional[int] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(FuelLog)
    if vehicle_id:
        query = query.filter(FuelLog.vehicle_id == vehicle_id)
    logs = query.order_by(FuelLog.recorded_at.desc()).limit(100).all()
    vehicles = {v.id: v for v in db.query(Vehicle).all()}
    return {
        "items": [
            {
                "id": l.id,
                "vehicle_id": l.vehicle_id,
                "vehicle_code": vehicles[l.vehicle_id].vehicle_code if l.vehicle_id in vehicles else None,
                "liters": l.liters,
                "cost_inr": l.cost_inr,
                "odometer_km": l.odometer_km,
                "efficiency_kmpl": l.efficiency_kmpl,
                "station_city": l.station_city,
                "recorded_at": l.recorded_at.isoformat() if l.recorded_at else None,
            }
            for l in logs
        ]
    }


@router.post("/fuel-logs", status_code=201)
def add_fuel_log(
    payload: FuelLogCreate,
    current_user: User = Depends(require_roles("Administrator", "Fleet Manager", "Driver")),
    db: Session = Depends(get_db),
):
    vehicle = db.query(Vehicle).filter(Vehicle.id == payload.vehicle_id).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found.")
    log = FuelLog(
        vehicle_id=payload.vehicle_id,
        driver_id=payload.driver_id or vehicle.assigned_driver_id,
        liters=payload.liters,
        cost_inr=payload.cost_inr,
        odometer_km=payload.odometer_km,
        efficiency_kmpl=payload.efficiency_kmpl,
        station_city=payload.station_city,
    )
    vehicle.current_fuel_level_pct = 96.0
    if payload.odometer_km > vehicle.odometer_km:
        vehicle.odometer_km = payload.odometer_km
    db.add(log)
    db.commit()
    db.refresh(log)
    return {"id": log.id, "message": "Fuel log recorded."}
