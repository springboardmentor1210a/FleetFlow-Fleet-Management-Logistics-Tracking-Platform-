from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.dependencies import require_roles
from app.models import FuelRecord, User, UserRole, Vehicle
from app.schemas import FuelRecordCreate, FuelRecordOut

router = APIRouter(prefix="/api/fuel", tags=["Fuel Monitoring"])
MANAGEMENT_ROLES = (UserRole.administrator, UserRole.fleet_manager)


def _serialize(record: FuelRecord) -> dict:
    return {
        "id": record.id,
        "vehicle_id": record.vehicle_id,
        "vehicle_code": record.vehicle.vehicle_id,
        "registration_number": record.vehicle.registration_number,
        "fuel_type": record.vehicle.fuel_type,
        "liters": record.liters,
        "odometer_km": record.odometer_km,
        "cost": record.cost,
        "recorded_at": record.recorded_at,
        "notes": record.notes,
        "created_at": record.created_at,
    }


@router.get("", response_model=list[FuelRecordOut])
def list_fuel_records(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGEMENT_ROLES)),
):
    records = (
        db.query(FuelRecord)
        .options(joinedload(FuelRecord.vehicle))
        .order_by(FuelRecord.recorded_at.desc(), FuelRecord.id.desc())
        .all()
    )
    return [_serialize(record) for record in records]


@router.post("", response_model=FuelRecordOut, status_code=status.HTTP_201_CREATED)
def create_fuel_record(
    payload: FuelRecordCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGEMENT_ROLES)),
):
    vehicle = db.query(Vehicle).filter(Vehicle.id == payload.vehicle_id).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")
    previous = (
        db.query(FuelRecord)
        .filter(FuelRecord.vehicle_id == payload.vehicle_id)
        .order_by(FuelRecord.odometer_km.desc())
        .first()
    )
    if previous and payload.odometer_km < previous.odometer_km:
        raise HTTPException(status_code=422, detail="Odometer reading cannot be lower than the previous reading")
    record = FuelRecord(**payload.model_dump())
    db.add(record)
    db.commit()
    record = (
        db.query(FuelRecord)
        .options(joinedload(FuelRecord.vehicle))
        .filter(FuelRecord.id == record.id)
        .first()
    )
    return _serialize(record)


@router.get("/analytics")
def fuel_analytics(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGEMENT_ROLES)),
):
    records = (
        db.query(FuelRecord)
        .options(joinedload(FuelRecord.vehicle))
        .order_by(FuelRecord.recorded_at.asc())
        .all()
    )
    total_liters = sum(record.liters for record in records)
    total_cost = sum(record.cost for record in records)

    by_fuel_type = {}
    by_vehicle = {}
    for record in records:
        fuel_type = record.vehicle.fuel_type
        vehicle_key = record.vehicle_id
        type_entry = by_fuel_type.setdefault(fuel_type, {"fuel_type": fuel_type, "liters": 0.0, "cost": 0.0, "vehicles": set()})
        type_entry["liters"] += record.liters
        type_entry["cost"] += record.cost
        type_entry["vehicles"].add(record.vehicle_id)

        vehicle_entry = by_vehicle.setdefault(vehicle_key, {
            "vehicle_id": record.vehicle_id,
            "vehicle_code": record.vehicle.vehicle_id,
            "registration_number": record.vehicle.registration_number,
            "fuel_type": fuel_type,
            "liters": 0.0,
            "cost": 0.0,
            "odometer_min": record.odometer_km,
            "odometer_max": record.odometer_km,
        })
        vehicle_entry["liters"] += record.liters
        vehicle_entry["cost"] += record.cost
        vehicle_entry["odometer_min"] = min(vehicle_entry["odometer_min"], record.odometer_km)
        vehicle_entry["odometer_max"] = max(vehicle_entry["odometer_max"], record.odometer_km)

    for entry in by_vehicle.values():
        distance = entry["odometer_max"] - entry["odometer_min"]
        entry["distance_km"] = round(distance, 1)
        entry["efficiency_km_per_liter"] = round(distance / entry["liters"], 2) if entry["liters"] and distance > 0 else None
        entry["average_cost_per_liter"] = round(entry["cost"] / entry["liters"], 2) if entry["liters"] else 0

    type_distribution = []
    for entry in by_fuel_type.values():
        entry["vehicle_count"] = len(entry["vehicles"])
        entry.pop("vehicles")
        entry["liters"] = round(entry["liters"], 2)
        entry["cost"] = round(entry["cost"], 2)
        type_distribution.append(entry)

    vehicles = list(by_vehicle.values())
    for entry in vehicles:
        entry["liters"] = round(entry["liters"], 2)
        entry["cost"] = round(entry["cost"], 2)
    vehicles.sort(key=lambda entry: entry["vehicle_code"])

    return {
        "total_liters": round(total_liters, 2),
        "total_cost": round(total_cost, 2),
        "record_count": len(records),
        "average_cost_per_liter": round(total_cost / total_liters, 2) if total_liters else 0,
        "fuel_type_distribution": type_distribution,
        "vehicle_performance": vehicles,
    }
