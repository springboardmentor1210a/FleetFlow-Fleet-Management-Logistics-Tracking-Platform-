from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr, ConfigDict, Field

from app.core.database import get_db
from app.dependencies.auth import require_roles
from app.models.user import User
from app.models.vehicle import Vehicle
from app.models.assignment import Assignment
from app.models.attendance import Attendance
from app.core.roles import UserRole


router = APIRouter(
    prefix="/drivers",
    tags=["Driver Management"]
)


# --------------------------------------------------
# REQUEST SCHEMA
# --------------------------------------------------

class DriverUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2)
    email: EmailStr | None = None
    license_number: str | None = None
    license_expiry_date: date | None = None

    model_config = ConfigDict(extra="forbid")


# --------------------------------------------------
# DUTY STATUS
# --------------------------------------------------

def get_driver_duty_status(db: Session, driver: User) -> str:

    if not driver.is_active:
        return "Inactive"

    if driver.is_off_duty:
        return "Off Duty"

    active_assignments = db.query(Assignment).filter(
        Assignment.driver_id == driver.id,
        Assignment.status.in_(["Active", "In Progress"])
    ).all()

    if any(
        assignment.status == "In Progress"
        or assignment.trip_status == "In Transit"
        for assignment in active_assignments
    ):
        return "On Duty"

    if active_assignments:
        return "Assigned"

    return "Available"


# --------------------------------------------------
# ATTENDANCE SUMMARY
# --------------------------------------------------

def get_driver_attendance(db: Session, driver: User):

    records = db.query(Attendance).filter(
        Attendance.driver_id == driver.id
    ).order_by(
        Attendance.attendance_date.desc()
    ).all()

    total = len(records)

    present = sum(
        1 for record in records
        if record.status == "Present"
    )

    absent = sum(
        1 for record in records
        if record.status == "Absent"
    )

    leave = sum(
        1 for record in records
        if record.status == "Leave"
    )

    percentage = (
        round((present / total) * 100, 2)
        if total else None
    )

    recent_records = []

    for record in records[:10]:
        recent_records.append({
            "id": record.id,
            "attendance_date": record.attendance_date,
            "status": record.status,
            "check_in": record.check_in,
            "check_out": record.check_out,
            "notes": record.notes
        })

    return {
        "total_records": total,
        "present_days": present,
        "absent_days": absent,
        "leave_days": leave,
        "attendance_percentage": percentage,
        "recent_records": recent_records
    }


# --------------------------------------------------
# PERFORMANCE SUMMARY
# --------------------------------------------------

def get_driver_performance(db: Session, driver: User):

    assignments = db.query(Assignment).filter(
        Assignment.driver_id == driver.id
    ).all()

    total = len(assignments)

    completed = sum(
        1 for assignment in assignments
        if (
            (assignment.trip_status or "").lower() == "delivered"
            or (assignment.status or "").lower()
            in ["completed", "delivered"]
        )
    )

    cancelled = sum(
        1 for assignment in assignments
        if (
            (assignment.trip_status or "").lower() == "cancelled"
            or (assignment.status or "").lower() == "cancelled"
        )
    )

    active = sum(
        1 for assignment in assignments
        if (
            (assignment.status or "").lower()
            in ["active", "in progress"]
            and (assignment.trip_status or "").lower()
            not in ["delivered", "cancelled"]
        )
    )

    completion_rate = (
        round((completed / total) * 100, 2)
        if total else None
    )

    return {
        "total_assignments": total,
        "completed_deliveries": completed,
        "active_assignments": active,
        "cancelled_assignments": cancelled,
        "completion_rate": completion_rate
    }


# --------------------------------------------------
# GET ALL DRIVERS
# --------------------------------------------------

@router.get("/")
def get_all_drivers(
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(
            UserRole.ADMINISTRATOR.value,
            UserRole.FLEET_MANAGER.value,
            UserRole.DISPATCHER.value
        )
    )
):

    drivers = db.query(User).filter(
        User.role == UserRole.DRIVER.value
    ).order_by(User.id.desc()).all()

    results = []

    for driver in drivers:

        vehicle = db.query(Vehicle).filter(
            Vehicle.assigned_driver_id == driver.id
        ).first()

        active_assignment = db.query(Assignment).filter(
            Assignment.driver_id == driver.id,
            Assignment.status.in_(["Active", "In Progress"])
        ).first()

        results.append({

            # Driver details
            "id": driver.id,
            "driver_id": driver.id,
            "username": driver.username,
            "full_name": driver.full_name,
            "email": driver.email,
            "role": driver.role,

            # Licence details
            "license_number": driver.license_number,
            "license_expiry_date": driver.license_expiry_date,

            # Account and duty details
            "is_active": driver.is_active,
            "is_off_duty": driver.is_off_duty,
            "duty_status": get_driver_duty_status(db, driver),

            # Assigned vehicle
            "assigned_vehicle": (
                vehicle.registration_number if vehicle else None
            ),

            # Assignment details
            "assignment_id": (
                active_assignment.id if active_assignment else None
            ),
            "trip_status": (
                active_assignment.trip_status
                if active_assignment else None
            ),

            # Attendance information
            "attendance": get_driver_attendance(db, driver),

            # Performance information
            "performance": get_driver_performance(db, driver)
        })

    return {
        "total_drivers": len(results),
        "drivers": results
    }


# --------------------------------------------------
# UPDATE DRIVER DETAILS
# Administrator and Fleet Manager
# --------------------------------------------------

@router.put("/{driver_id}")
def update_driver(
    driver_id: int,
    driver_data: DriverUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(
            UserRole.ADMINISTRATOR.value,
            UserRole.FLEET_MANAGER.value
        )
    )
):

    driver = db.query(User).filter(
        User.id == driver_id,
        User.role == UserRole.DRIVER.value
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail="Driver not found"
        )

    updates = driver_data.model_dump(exclude_unset=True)

    if not updates:
        raise HTTPException(
            status_code=400,
            detail="No details provided for update"
        )

    if "full_name" in updates:

        if updates["full_name"] is None or not updates["full_name"].strip():
            raise HTTPException(
                status_code=400,
                detail="Driver name cannot be empty"
            )

        driver.full_name = updates["full_name"].strip()

    if "email" in updates:

        if updates["email"] is None:
            raise HTTPException(
                status_code=400,
                detail="Email cannot be empty"
            )

        existing_user = db.query(User).filter(
            User.email == updates["email"],
            User.id != driver_id
        ).first()

        if existing_user:
            raise HTTPException(
                status_code=409,
                detail="This email address is already registered"
            )

        driver.email = updates["email"]

    if "license_number" in updates:

        license_number = updates["license_number"]

        if license_number is not None:
            license_number = license_number.strip()

            if not license_number:
                license_number = None

        if license_number is not None:

            existing_license = db.query(User).filter(
                User.license_number == license_number,
                User.id != driver_id
            ).first()

            if existing_license:
                raise HTTPException(
                    status_code=409,
                    detail="This licence number is already registered"
                )

        driver.license_number = license_number

    if "license_expiry_date" in updates:
        driver.license_expiry_date = updates["license_expiry_date"]

    db.commit()
    db.refresh(driver)

    return {
        "message": "Driver details updated successfully",
        "driver": {
            "id": driver.id,
            "driver_id": driver.id,
            "username": driver.username,
            "full_name": driver.full_name,
            "email": driver.email,
            "role": driver.role,
            "license_number": driver.license_number,
            "license_expiry_date": driver.license_expiry_date,
            "is_active": driver.is_active,
            "duty_status": get_driver_duty_status(db, driver),
            "attendance": get_driver_attendance(db, driver),
            "performance": get_driver_performance(db, driver)
        }
    }


# --------------------------------------------------
# ACTIVATE OR DEACTIVATE DRIVER
# Administrator and Fleet Manager
# --------------------------------------------------

@router.put("/{driver_id}/status")
def update_driver_status(
    driver_id: int,
    is_active: bool,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(
            UserRole.ADMINISTRATOR.value,
            UserRole.FLEET_MANAGER.value
        )
    )
):

    driver = db.query(User).filter(
        User.id == driver_id,
        User.role == UserRole.DRIVER.value
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail="Driver not found"
        )

    driver.is_active = is_active

    db.commit()
    db.refresh(driver)

    return {
        "message": "Driver account status updated successfully",
        "id": driver.id,
        "full_name": driver.full_name,
        "is_active": driver.is_active,
        "duty_status": get_driver_duty_status(db, driver)
    }


# --------------------------------------------------
# MANUALLY SET DRIVER OFF DUTY / AVAILABLE
# --------------------------------------------------

@router.put("/{driver_id}/duty-status")
def update_driver_duty_status(
    driver_id: int,
    is_off_duty: bool,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(
            UserRole.ADMINISTRATOR.value,
            UserRole.FLEET_MANAGER.value,
            UserRole.DISPATCHER.value
        )
    )
):

    driver = db.query(User).filter(
        User.id == driver_id,
        User.role == UserRole.DRIVER.value
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail="Driver not found"
        )

    if not driver.is_active:
        raise HTTPException(
            status_code=400,
            detail="Inactive drivers cannot change duty status"
        )

    if is_off_duty:

        active_assignment = db.query(Assignment).filter(
            Assignment.driver_id == driver.id,
            Assignment.status.in_(["Active", "In Progress"])
        ).first()

        if active_assignment:
            raise HTTPException(
                status_code=409,
                detail=(
                    "Driver has an active assignment. "
                    "Complete or cancel it before setting Off Duty."
                )
            )

    driver.is_off_duty = is_off_duty

    db.commit()
    db.refresh(driver)

    return {
        "message": "Driver duty status updated successfully",
        "id": driver.id,
        "full_name": driver.full_name,
        "is_off_duty": driver.is_off_duty,
        "duty_status": get_driver_duty_status(db, driver)
    }


# --------------------------------------------------
# DELETE DRIVER
# Administrator only
# --------------------------------------------------

@router.delete("/{driver_id}")
def delete_driver(
    driver_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(UserRole.ADMINISTRATOR.value)
    )
):

    driver = db.query(User).filter(
        User.id == driver_id,
        User.role == UserRole.DRIVER.value
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail="Driver not found"
        )

    assigned_vehicle = db.query(Vehicle).filter(
        Vehicle.assigned_driver_id == driver_id
    ).first()

    if assigned_vehicle:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Cannot delete this driver because vehicle "
                f"{assigned_vehicle.registration_number} is assigned "
                f"to them. Remove the assignment first."
            )
        )

    active_assignment = db.query(Assignment).filter(
        Assignment.driver_id == driver_id,
        Assignment.status.in_(["Active", "In Progress"])
    ).first()

    if active_assignment:
        raise HTTPException(
            status_code=409,
            detail="Cannot delete a driver with an active assignment."
        )

    db.delete(driver)
    db.commit()

    return {
        "message": "Driver deleted successfully",
        "driver_id": driver_id
    }