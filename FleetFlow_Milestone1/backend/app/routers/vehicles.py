from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import cast, String
from app.database import get_db
from app.dependencies import get_current_user, require_roles
from app.models import User, UserRole, Vehicle
from app.schemas import VehicleCreate, VehicleOut, VehicleUpdate

router = APIRouter(prefix="/api/vehicles", tags=["Vehicles"])

def serialize(vehicle: Vehicle):
    return {
        "id": vehicle.id,
        "vehicle_id": vehicle.vehicle_id,
        "registration_number": vehicle.registration_number,
        "vehicle_type": vehicle.vehicle_type,
        "capacity": vehicle.capacity,
        "fuel_type": vehicle.fuel_type,
        "status": vehicle.status,
        "assigned_driver_id": vehicle.assigned_driver_id,
        "assigned_driver_name": vehicle.assigned_driver.full_name if vehicle.assigned_driver else None,
        "created_at": vehicle.created_at,
    }

@router.get("", response_model=list[VehicleOut])
def list_vehicles(
    search: str | None = Query(default=None, max_length=80),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    query = db.query(Vehicle).options(joinedload(Vehicle.assigned_driver))
    if user.role == UserRole.driver:
        query = query.filter(Vehicle.assigned_driver_id == user.id)
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            (Vehicle.vehicle_id.ilike(term)) |
            (Vehicle.registration_number.ilike(term)) |
            (Vehicle.vehicle_type.ilike(term)) |
            (cast(Vehicle.status, String).ilike(term))
        )
    return [serialize(v) for v in query.order_by(Vehicle.id.asc()).all()]

@router.post("", response_model=VehicleOut, status_code=status.HTTP_201_CREATED)
def create_vehicle(
    payload: VehicleCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.administrator, UserRole.fleet_manager)),
):
    if db.query(Vehicle).filter((Vehicle.vehicle_id == payload.vehicle_id) | (Vehicle.registration_number == payload.registration_number)).first():
        raise HTTPException(status_code=409, detail="Vehicle ID or registration number already exists")
    if payload.assigned_driver_id and not db.query(User).filter(
        User.id == payload.assigned_driver_id,
        User.role == UserRole.driver,
        User.is_active.is_(True),
    ).first():
        raise HTTPException(status_code=400, detail="Assigned user must be an active driver")
    vehicle = Vehicle(**payload.model_dump())
    db.add(vehicle)
    db.commit()
    db.refresh(vehicle)
    return serialize(vehicle)

@router.get("/{vehicle_pk}", response_model=VehicleOut)
def get_vehicle(vehicle_pk: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    vehicle = db.query(Vehicle).options(joinedload(Vehicle.assigned_driver)).filter(Vehicle.id == vehicle_pk).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")
    if user.role == UserRole.driver and vehicle.assigned_driver_id != user.id:
        raise HTTPException(status_code=403, detail="You can only access vehicles assigned to you")
    return serialize(vehicle)

@router.patch("/{vehicle_pk}", response_model=VehicleOut)
def update_vehicle(
    vehicle_pk: int,
    payload: VehicleUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.administrator, UserRole.fleet_manager)),
):
    vehicle = db.query(Vehicle).options(joinedload(Vehicle.assigned_driver)).filter(Vehicle.id == vehicle_pk).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")
    changes = payload.model_dump(exclude_unset=True)
    if "assigned_driver_id" in changes and changes["assigned_driver_id"] is not None:
        driver = db.query(User).filter(
            User.id == changes["assigned_driver_id"],
            User.role == UserRole.driver,
            User.is_active.is_(True),
        ).first()
        if not driver:
            raise HTTPException(status_code=400, detail="Assigned user must be a driver")
    if "registration_number" in changes:
        duplicate = db.query(Vehicle).filter(Vehicle.registration_number == changes["registration_number"], Vehicle.id != vehicle_pk).first()
        if duplicate:
            raise HTTPException(status_code=409, detail="Registration number already exists")
    for key, value in changes.items():
        setattr(vehicle, key, value)
    db.commit()
    db.refresh(vehicle)
    return serialize(vehicle)

@router.delete("/{vehicle_pk}", status_code=status.HTTP_204_NO_CONTENT)
def delete_vehicle(
    vehicle_pk: int,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(UserRole.administrator)),
):
    vehicle = db.query(Vehicle).filter(Vehicle.id == vehicle_pk).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")
    db.delete(vehicle)
    db.commit()
