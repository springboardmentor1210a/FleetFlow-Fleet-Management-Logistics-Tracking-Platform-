from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.api.dependencies import require_roles, READERS, DISPATCH
from app.api.operations import emit
from app.core.database import get_db
from app.models import Vehicle, User, Shipment, Trip
from app.schemas.user import UserRole
from app.schemas.vehicle import VehicleCreate, VehicleResponse, VehicleList

router = APIRouter(prefix='/api/vehicles', tags=['Vehicles'])

@router.get('', response_model=VehicleList)
def list_vehicles(db: Session = Depends(get_db), user: User = Depends(require_roles(*READERS))):
    vehicles = db.scalars(select(Vehicle).order_by(Vehicle.vehicle_id)).all()
    return {'total_vehicles': len(vehicles), 'vehicles': vehicles}

@router.post('', response_model=VehicleResponse, status_code=201)
def register_vehicle(data: VehicleCreate, db: Session = Depends(get_db), user: User = Depends(require_roles(*DISPATCH))):
    if data.assigned_driver_id:
        driver = db.get(User, data.assigned_driver_id)
        if not driver or driver.role != UserRole.DRIVER.value or not driver.is_active:
            raise HTTPException(422, 'Assigned driver must be an active driver account')
    vehicle = Vehicle(**data.model_dump())
    db.add(vehicle)
    emit(db, "Fleet", vehicle.vehicle_id, f"Registered by {user.full_name}")
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Vehicle ID or registration number already exists')
    db.refresh(vehicle)
    return vehicle

@router.patch('/{vehicle_id}/status', response_model=VehicleResponse)
def update_status(vehicle_id: str, status_value: str, db: Session = Depends(get_db), user: User = Depends(require_roles(*DISPATCH))):
    if status_value not in ('Available', 'In Transit', 'Maintenance'):
        raise HTTPException(422, 'Invalid vehicle status')
    vehicle = db.scalar(select(Vehicle).where(Vehicle.vehicle_id == vehicle_id).with_for_update())
    if not vehicle:
        raise HTTPException(404, 'Vehicle not found')
    if status_value != 'In Transit' and db.scalar(select(Trip.id).join(Shipment, Trip.shipment_id == Shipment.id).where(
            Shipment.vehicle_id == vehicle.id, Trip.status.in_(['In Transit', 'Delayed', 'Stopped']))):
        raise HTTPException(409, 'Vehicle has an active trip; finish the trip before changing status')
    emit(db, "Fleet", vehicle.vehicle_id, f"{user.full_name} set status to {status_value}")
    vehicle.status = status_value
    db.commit()
    db.refresh(vehicle)
    return vehicle
