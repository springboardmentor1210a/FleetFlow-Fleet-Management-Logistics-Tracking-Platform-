from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import func
from pydantic import BaseModel, Field

from app.core.database import get_db
from app.core.roles import UserRole
from app.dependencies.auth import get_current_user, require_roles
from app.models.vehicle import Vehicle
from app.schemas.vehicle import (
    VehicleCreate,
    VehicleUpdate,
    VehicleResponse
)

router = APIRouter(
    prefix="/vehicles",
    tags=["Vehicles"]
)


class GPSLocationUpdate(BaseModel):
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)


# View all vehicles
@router.get("/", response_model=list[VehicleResponse])
def get_vehicles(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    return db.query(Vehicle).order_by(Vehicle.id.desc()).all()


# View one vehicle
@router.get("/{vehicle_id}", response_model=VehicleResponse)
def get_vehicle(
    vehicle_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    vehicle = db.query(Vehicle).filter(
        Vehicle.id == vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(
            status_code=404,
            detail="Vehicle not found"
        )

    return vehicle


# Add a vehicle
@router.post(
    "/",
    response_model=VehicleResponse,
    status_code=status.HTTP_201_CREATED
)
def create_vehicle(
    vehicle_data: VehicleCreate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles(
            UserRole.ADMINISTRATOR.value,
            UserRole.FLEET_MANAGER.value
        )
    )
):
    existing_vehicle = db.query(Vehicle).filter(
        Vehicle.registration_number == vehicle_data.registration_number
    ).first()

    if existing_vehicle:
        raise HTTPException(
            status_code=400,
            detail="Vehicle registration number already exists"
        )

    vehicle = Vehicle(**vehicle_data.model_dump())

    db.add(vehicle)
    db.commit()
    db.refresh(vehicle)

    return vehicle


# Update a vehicle
@router.put("/{vehicle_id}", response_model=VehicleResponse)
def update_vehicle(
    vehicle_id: int,
    vehicle_data: VehicleUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles(
            UserRole.ADMINISTRATOR.value,
            UserRole.FLEET_MANAGER.value
        )
    )
):
    vehicle = db.query(Vehicle).filter(
        Vehicle.id == vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(
            status_code=404,
            detail="Vehicle not found"
        )

    updates = vehicle_data.model_dump(exclude_unset=True)

    if "registration_number" in updates:
        existing = db.query(Vehicle).filter(
            Vehicle.registration_number == updates["registration_number"],
            Vehicle.id != vehicle_id
        ).first()

        if existing:
            raise HTTPException(
                status_code=400,
                detail="Registration number already exists"
            )

    for key, value in updates.items():
        setattr(vehicle, key, value)

    db.commit()
    db.refresh(vehicle)

    return vehicle


# Delete a vehicle
@router.delete("/{vehicle_id}")
def delete_vehicle(
    vehicle_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(
        require_roles(
            UserRole.ADMINISTRATOR.value,
            UserRole.FLEET_MANAGER.value
        )
    )
):
    vehicle = db.query(Vehicle).filter(
        Vehicle.id == vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(
            status_code=404,
            detail="Vehicle not found"
        )

    db.delete(vehicle)
    db.commit()

    return {
        "message": "Vehicle deleted successfully"
    }


# Update vehicle GPS location
@router.patch("/{vehicle_id}/location")
def update_vehicle_location(
    vehicle_id: int,
    location: GPSLocationUpdate,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    vehicle = db.query(Vehicle).filter(
        Vehicle.id == vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(
            status_code=404,
            detail="Vehicle not found."
        )

    # Administrator and Fleet Manager can update any vehicle.
    if current_user.role in [
        UserRole.ADMINISTRATOR.value,
        UserRole.FLEET_MANAGER.value
    ]:
        pass

    # Drivers can update only their assigned vehicle.
    elif current_user.role == UserRole.DRIVER.value:
        if vehicle.assigned_driver_id != current_user.id:
            raise HTTPException(
                status_code=403,
                detail="Drivers can update GPS location only for their assigned vehicle."
            )

    # Dispatchers and other roles cannot update GPS locations.
    else:
        raise HTTPException(
            status_code=403,
            detail="You do not have permission to update vehicle GPS locations."
        )

    vehicle.latitude = location.latitude
    vehicle.longitude = location.longitude
    vehicle.gps_updated_at = func.now()

    db.commit()
    db.refresh(vehicle)

    return {
        "message": "Vehicle GPS location updated successfully",
        "vehicle_id": vehicle.id,
        "registration_number": vehicle.registration_number,
        "latitude": vehicle.latitude,
        "longitude": vehicle.longitude,
        "gps_updated_at": vehicle.gps_updated_at
    }