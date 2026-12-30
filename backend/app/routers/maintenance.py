from datetime import date

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.notification_service import create_notifications_for_users
from app.core.roles import UserRole
from app.core.vehicle_status import sync_vehicle_status
from app.dependencies.auth import require_roles

from app.models.maintenance import Maintenance
from app.models.vehicle import Vehicle
from app.models.assignment import Assignment
from app.models.user import User

from app.schemas.maintenance import MaintenanceCreate, MaintenanceUpdate


router = APIRouter(
    prefix="/maintenance",
    tags=["Maintenance"]
)


# Administrators can view maintenance records.
# Fleet Managers and Dispatchers can manage maintenance.
MAINTENANCE_VIEW_ROLES = [
    UserRole.ADMINISTRATOR,
    UserRole.FLEET_MANAGER,
    UserRole.DISPATCHER
]

MAINTENANCE_MANAGE_ROLES = [
    UserRole.FLEET_MANAGER,
    UserRole.DISPATCHER
]


def notify_maintenance_users(
    db: Session,
    record: Maintenance,
    vehicle: Vehicle,
    title: str,
    message: str,
    notification_type: str
):
    user_ids = set()

    if vehicle and vehicle.assigned_driver_id:
        user_ids.add(vehicle.assigned_driver_id)

    recipients = db.query(User.id).filter(
        User.role.in_([
            UserRole.ADMINISTRATOR.value,
            UserRole.FLEET_MANAGER.value,
            UserRole.DISPATCHER.value
        ])
    ).all()

    user_ids.update(user.id for user in recipients)

    if user_ids:
        create_notifications_for_users(
            db=db,
            user_ids=list(user_ids),
            title=title,
            message=message,
            notification_type=notification_type
        )


def get_maintenance_response(db: Session, record: Maintenance):
    vehicle = db.query(Vehicle).filter(
        Vehicle.id == record.vehicle_id
    ).first()

    driver = None

    if vehicle and vehicle.assigned_driver_id:
        driver = db.query(User).filter(
            User.id == vehicle.assigned_driver_id
        ).first()

    active_assignment = db.query(Assignment).filter(
        Assignment.vehicle_id == record.vehicle_id,
        Assignment.status.in_(["Active", "In Progress"])
    ).first()

    return {
        "id": record.id,
        "maintenance_number": record.maintenance_number,
        "vehicle_id": record.vehicle_id,
        "vehicle_number": (
            vehicle.registration_number if vehicle else "Unknown"
        ),
        "vehicle_type": (
            vehicle.vehicle_type if vehicle else "Unknown"
        ),
        "vehicle_status": (
            vehicle.status if vehicle else "Unknown"
        ),
        "assigned_driver_id": (
            vehicle.assigned_driver_id if vehicle else None
        ),
        "assigned_driver": (
            driver.full_name if driver else "Not Assigned"
        ),
        "assignment_status": (
            active_assignment.status
            if active_assignment else "No Active Assignment"
        ),
        "maintenance_type": record.maintenance_type,
        "description": record.description,
        "service_date": (
            str(record.service_date)
            if record.service_date else None
        ),
        "scheduled_start_time": (
            str(record.scheduled_start_time)
            if record.scheduled_start_time else None
        ),
        "expected_completion": (
            str(record.expected_completion)
            if record.expected_completion else None
        ),
        "actual_completion_date": (
            str(record.actual_completion_date)
            if record.actual_completion_date else None
        ),
        "cost": record.cost,
        "notes": record.notes,
        "status": record.status,
        "created_at": (
            str(record.created_at)
            if record.created_at else None
        )
    }


# --------------------------------------------------
# GET ALL MAINTENANCE RECORDS
# Administrator, Fleet Manager and Dispatcher
# --------------------------------------------------

@router.get("/")
def get_maintenance_records(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MAINTENANCE_VIEW_ROLES)
    )
):
    records = db.query(Maintenance).order_by(
        Maintenance.id.desc()
    ).all()

    return {
        "maintenance": [
            get_maintenance_response(db, record)
            for record in records
        ]
    }


# --------------------------------------------------
# CREATE MAINTENANCE
# Fleet Manager and Dispatcher only
# --------------------------------------------------

@router.post("/", status_code=status.HTTP_201_CREATED)
def create_maintenance(
    data: MaintenanceCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MAINTENANCE_MANAGE_ROLES)
    )
):
    vehicle = db.query(Vehicle).filter(
        Vehicle.id == data.vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(
            status_code=404,
            detail="Vehicle not found"
        )

    if vehicle.status and vehicle.status.lower() == "under maintenance":
        raise HTTPException(
            status_code=400,
            detail="Vehicle is already under maintenance"
        )

    record = Maintenance(
        maintenance_number="TEMP",
        **data.model_dump()
    )

    db.add(record)
    db.flush()

    record.maintenance_number = f"MNT-{record.id:05d}"

    notify_maintenance_users(
        db,
        record,
        vehicle,
        "New Maintenance Scheduled",
        (
            f"Maintenance {record.maintenance_number} has been "
            f"scheduled for vehicle {vehicle.registration_number}."
        ),
        "Maintenance"
    )

    db.commit()
    db.refresh(record)

    return {
        "message": "Maintenance scheduled successfully",
        "maintenance_id": record.id,
        "maintenance_number": record.maintenance_number
    }


# --------------------------------------------------
# UPDATE MAINTENANCE
# Fleet Manager and Dispatcher only
# Scheduled and In Progress records can be edited
# --------------------------------------------------

@router.put("/{maintenance_id}")
def update_maintenance(
    maintenance_id: int,
    data: MaintenanceUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MAINTENANCE_MANAGE_ROLES)
    )
):
    record = db.query(Maintenance).filter(
        Maintenance.id == maintenance_id
    ).first()

    if not record:
        raise HTTPException(
            status_code=404,
            detail="Maintenance record not found"
        )

    if record.status not in ["Scheduled", "In Progress"]:
        raise HTTPException(
            status_code=400,
            detail="Only scheduled or in-progress maintenance can be edited"
        )

    update_data = data.model_dump(exclude_unset=True)

    for key, value in update_data.items():
        setattr(record, key, value)

    db.commit()
    db.refresh(record)

    return {
        "message": "Maintenance record updated successfully"
    }


# --------------------------------------------------
# START MAINTENANCE
# Fleet Manager and Dispatcher only
# --------------------------------------------------

@router.patch("/{maintenance_id}/start")
def start_maintenance(
    maintenance_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MAINTENANCE_MANAGE_ROLES)
    )
):
    record = db.query(Maintenance).filter(
        Maintenance.id == maintenance_id
    ).first()

    if not record:
        raise HTTPException(
            status_code=404,
            detail="Maintenance record not found"
        )

    if record.status != "Scheduled":
        raise HTTPException(
            status_code=400,
            detail="Only scheduled maintenance can be started"
        )

    vehicle = db.query(Vehicle).filter(
        Vehicle.id == record.vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(
            status_code=404,
            detail="Vehicle not found"
        )

    existing = db.query(Maintenance).filter(
        Maintenance.vehicle_id == vehicle.id,
        Maintenance.status == "In Progress",
        Maintenance.id != record.id
    ).first()

    if existing:
        raise HTTPException(
            status_code=400,
            detail="Vehicle already has maintenance in progress"
        )

    record.status = "In Progress"

    db.flush()
    sync_vehicle_status(db, vehicle.id)

    notify_maintenance_users(
        db,
        record,
        vehicle,
        "Maintenance Started",
        (
            f"Maintenance {record.maintenance_number} has started "
            f"for vehicle {vehicle.registration_number}."
        ),
        "Maintenance"
    )

    db.commit()

    return {
        "message": "Maintenance started successfully"
    }


# --------------------------------------------------
# COMPLETE MAINTENANCE
# Fleet Manager and Dispatcher only
# --------------------------------------------------

@router.patch("/{maintenance_id}/complete")
def complete_maintenance(
    maintenance_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MAINTENANCE_MANAGE_ROLES)
    )
):
    record = db.query(Maintenance).filter(
        Maintenance.id == maintenance_id
    ).first()

    if not record:
        raise HTTPException(
            status_code=404,
            detail="Maintenance record not found"
        )

    if record.status != "In Progress":
        raise HTTPException(
            status_code=400,
            detail="Only in-progress maintenance can be completed"
        )

    vehicle = db.query(Vehicle).filter(
        Vehicle.id == record.vehicle_id
    ).first()

    record.status = "Completed"
    record.actual_completion_date = date.today()

    db.flush()

    if vehicle:
        sync_vehicle_status(db, vehicle.id)

        notify_maintenance_users(
            db,
            record,
            vehicle,
            "Maintenance Completed",
            (
                f"Maintenance {record.maintenance_number} has been "
                f"completed for vehicle {vehicle.registration_number}."
            ),
            "Maintenance"
        )

    db.commit()

    return {
        "message": "Maintenance completed successfully"
    }


# --------------------------------------------------
# CANCEL MAINTENANCE
# Fleet Manager and Dispatcher only
# --------------------------------------------------

@router.patch("/{maintenance_id}/cancel")
def cancel_maintenance(
    maintenance_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MAINTENANCE_MANAGE_ROLES)
    )
):
    record = db.query(Maintenance).filter(
        Maintenance.id == maintenance_id
    ).first()

    if not record:
        raise HTTPException(
            status_code=404,
            detail="Maintenance record not found"
        )

    if record.status not in ["Scheduled", "In Progress"]:
        raise HTTPException(
            status_code=400,
            detail="Maintenance cannot be cancelled"
        )

    vehicle = db.query(Vehicle).filter(
        Vehicle.id == record.vehicle_id
    ).first()

    record.status = "Cancelled"

    db.flush()

    if vehicle:
        sync_vehicle_status(db, vehicle.id)

        notify_maintenance_users(
            db,
            record,
            vehicle,
            "Maintenance Cancelled",
            (
                f"Maintenance {record.maintenance_number} has been "
                f"cancelled for vehicle {vehicle.registration_number}."
            ),
            "Maintenance"
        )

    db.commit()

    return {
        "message": "Maintenance cancelled successfully"
    }