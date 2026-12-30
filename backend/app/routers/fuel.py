from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import and_, or_

from app.core.database import get_db
from app.core.roles import UserRole
from app.dependencies.auth import require_roles

from app.models.fuel import FuelRecord
from app.models.vehicle import Vehicle
from app.models.assignment import Assignment
from app.models.user import User

from app.schemas.fuel import (
    FuelRecordCreate,
    FuelRecordResponse
)


router = APIRouter(
    prefix="/fuel",
    tags=["Fuel Monitoring"]
)


MANAGER_ROLES = [
    UserRole.ADMINISTRATOR,
    UserRole.FLEET_MANAGER
]


def validate_vehicle_and_assignment(
    db: Session,
    vehicle_id: int,
    assignment_id: int | None
):
    vehicle = db.query(Vehicle).filter(
        Vehicle.id == vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(
            status_code=404,
            detail="Vehicle not found"
        )

    if assignment_id is not None:
        assignment = db.query(Assignment).filter(
            Assignment.id == assignment_id
        ).first()

        if not assignment:
            raise HTTPException(
                status_code=404,
                detail="Assignment not found"
            )

        if assignment.vehicle_id != vehicle_id:
            raise HTTPException(
                status_code=400,
                detail="Assignment does not belong to this vehicle"
            )


@router.post(
    "/",
    status_code=status.HTTP_201_CREATED
)
def create_fuel_record(
    data: FuelRecordCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MANAGER_ROLES)
    )
):

    validate_vehicle_and_assignment(
        db,
        data.vehicle_id,
        data.assignment_id
    )

    previous_record = db.query(FuelRecord).filter(
        FuelRecord.vehicle_id == data.vehicle_id
    ).order_by(
        FuelRecord.odometer_reading.desc()
    ).first()

    if (
        previous_record
        and data.odometer_reading < previous_record.odometer_reading
    ):
        raise HTTPException(
            status_code=400,
            detail=(
                "Odometer reading cannot be less than "
                "the previous recorded reading."
            )
        )

    record = FuelRecord(
        **data.model_dump()
    )

    db.add(record)
    db.commit()
    db.refresh(record)

    return {
        "message": "Fuel record created successfully",
        "fuel_record": FuelRecordResponse.model_validate(record)
    }


@router.get("/")
def get_all_fuel_records(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MANAGER_ROLES)
    )
):

    records = db.query(FuelRecord).order_by(
        FuelRecord.fuel_date.desc(),
        FuelRecord.id.desc()
    ).all()

    return {
        "total_records": len(records),
        "fuel_records": [
            FuelRecordResponse.model_validate(record)
            for record in records
        ]
    }


@router.get("/vehicle/{vehicle_id}")
def get_vehicle_fuel_records(
    vehicle_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MANAGER_ROLES)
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

    records = db.query(FuelRecord).filter(
        FuelRecord.vehicle_id == vehicle_id
    ).order_by(
        FuelRecord.fuel_date.desc(),
        FuelRecord.id.desc()
    ).all()

    return {
        "vehicle_id": vehicle.id,
        "registration_number": vehicle.registration_number,
        "total_records": len(records),
        "fuel_records": [
            FuelRecordResponse.model_validate(record)
            for record in records
        ]
    }


@router.get("/{fuel_id}")
def get_fuel_record(
    fuel_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MANAGER_ROLES)
    )
):

    record = db.query(FuelRecord).filter(
        FuelRecord.id == fuel_id
    ).first()

    if not record:
        raise HTTPException(
            status_code=404,
            detail="Fuel record not found"
        )

    return FuelRecordResponse.model_validate(record)


@router.put("/{fuel_id}")
def update_fuel_record(
    fuel_id: int,
    data: FuelRecordCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MANAGER_ROLES)
    )
):

    record = db.query(FuelRecord).filter(
        FuelRecord.id == fuel_id
    ).first()

    if not record:
        raise HTTPException(
            status_code=404,
            detail="Fuel record not found"
        )

    validate_vehicle_and_assignment(
        db,
        data.vehicle_id,
        data.assignment_id
    )

    # Find the previous record for this vehicle
    previous_record = db.query(FuelRecord).filter(
        FuelRecord.vehicle_id == data.vehicle_id,
        FuelRecord.id != fuel_id,
        or_(
            FuelRecord.fuel_date < data.fuel_date,
            and_(
                FuelRecord.fuel_date == data.fuel_date,
                FuelRecord.id < fuel_id
            )
        )
    ).order_by(
        FuelRecord.fuel_date.desc(),
        FuelRecord.id.desc()
    ).first()

    # Find the next record for this vehicle
    next_record = db.query(FuelRecord).filter(
        FuelRecord.vehicle_id == data.vehicle_id,
        FuelRecord.id != fuel_id,
        or_(
            FuelRecord.fuel_date > data.fuel_date,
            and_(
                FuelRecord.fuel_date == data.fuel_date,
                FuelRecord.id > fuel_id
            )
        )
    ).order_by(
        FuelRecord.fuel_date.asc(),
        FuelRecord.id.asc()
    ).first()

    if (
        previous_record
        and data.odometer_reading < previous_record.odometer_reading
    ):
        raise HTTPException(
            status_code=400,
            detail="Odometer reading cannot be less than the previous fuel record."
        )

    if (
        next_record
        and data.odometer_reading > next_record.odometer_reading
    ):
        raise HTTPException(
            status_code=400,
            detail="Odometer reading cannot be greater than the next fuel record."
        )

    # Update all editable fields
    update_data = data.model_dump()

    for field, value in update_data.items():
        setattr(record, field, value)

    db.commit()
    db.refresh(record)

    return {
        "message": "Fuel record updated successfully",
        "fuel_record": FuelRecordResponse.model_validate(record)
    }