from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.notification_service import (
    create_notifications_for_users
)
from app.core.roles import UserRole
from app.core.vehicle_status import (
    get_vehicle_status,
    sync_vehicle_status
)

from app.dependencies.auth import (
    get_current_user,
    require_roles
)

from app.models.assignment import Assignment
from app.models.vehicle import Vehicle
from app.models.user import User
from app.models.maintenance import Maintenance

from app.schemas.assignment import (
    AssignmentCreate,
    AssignmentUpdate
)


router = APIRouter(
    prefix="/assignments",
    tags=["Assignments"]
)


MANAGER_ROLES = [
    UserRole.ADMINISTRATOR,
    UserRole.FLEET_MANAGER,
    UserRole.DISPATCHER
]

ACTIVE_STATUSES = ["Active", "In Progress"]


def get_role(user):
    role = user.role

    if hasattr(role, "value"):
        role = role.value

    return str(role).strip()


def to_utc(value):
    if value is None:
        return None

    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)

    return value.astimezone(timezone.utc)


def notify_assignment_users(
    db: Session,
    assignment: Assignment,
    title: str,
    message: str,
    notification_type: str
):
    user_ids = {
        assignment.driver_id,
        assignment.created_by
    }

    managers = db.query(User.id).filter(
        User.role.in_([
            UserRole.ADMINISTRATOR.value,
            UserRole.FLEET_MANAGER.value
        ])
    ).all()

    user_ids.update(
        manager.id for manager in managers
    )

    user_ids.discard(None)

    create_notifications_for_users(
        db=db,
        user_ids=list(user_ids),
        title=title,
        message=message,
        notification_type=notification_type
    )


def check_schedule_conflicts(
    db: Session,
    vehicle_id: int,
    driver_id: int,
    departure_at,
    arrival_at,
    exclude_assignment_id=None
):
    vehicle = db.query(Vehicle).filter(
        Vehicle.id == vehicle_id
    ).first()

    if not vehicle:
        raise HTTPException(
            status_code=404,
            detail="Vehicle not found"
        )

    if vehicle.status.lower() not in ["available", "assigned"]:
        raise HTTPException(
            status_code=400,
            detail="Vehicle is not available"
        )

    maintenance = db.query(Maintenance).filter(
        Maintenance.vehicle_id == vehicle_id,
        Maintenance.status == "In Progress"
    ).first()

    if maintenance:
        raise HTTPException(
            status_code=400,
            detail="Vehicle is under maintenance"
        )

    driver = db.query(User).filter(
        User.id == driver_id,
        User.role == UserRole.DRIVER.value,
        User.is_active.is_(True)
    ).first()

    if not driver:
        raise HTTPException(
            status_code=404,
            detail="Active registered driver not found"
        )

    if driver.is_off_duty:
        raise HTTPException(
            status_code=400,
            detail="Driver is Off Duty and cannot receive a new assignment."
        )

    if bool(departure_at) != bool(arrival_at):
        raise HTTPException(
            status_code=400,
            detail="Provide both departure and expected arrival times."
        )

    if departure_at and arrival_at:
        departure_at = to_utc(departure_at)
        arrival_at = to_utc(arrival_at)

        if arrival_at <= departure_at:
            raise HTTPException(
                status_code=400,
                detail="Expected arrival must be later than departure."
            )

    query = db.query(Assignment).filter(
        Assignment.status.in_(ACTIVE_STATUSES)
    )

    if exclude_assignment_id is not None:
        query = query.filter(
            Assignment.id != exclude_assignment_id
        )

    existing_assignments = query.filter(
        (Assignment.vehicle_id == vehicle_id)
        | (Assignment.driver_id == driver_id)
    ).all()

    for existing in existing_assignments:
        same_vehicle = existing.vehicle_id == vehicle_id
        same_driver = existing.driver_id == driver_id

        existing_departure = to_utc(
            existing.planned_departure_at
        )

        existing_arrival = to_utc(
            existing.expected_arrival_at
        )

        if not existing_departure or not existing_arrival:
            if same_vehicle:
                raise HTTPException(
                    status_code=400,
                    detail="Vehicle already has an active assignment without a complete schedule."
                )

            if same_driver:
                raise HTTPException(
                    status_code=400,
                    detail="Driver already has an active assignment without a complete schedule."
                )

        if not departure_at or not arrival_at:
            if same_vehicle:
                raise HTTPException(
                    status_code=400,
                    detail="Vehicle already has an active scheduled trip."
                )

            if same_driver:
                raise HTTPException(
                    status_code=400,
                    detail="Driver already has an active scheduled trip."
                )

        overlaps = (
            departure_at < existing_arrival
            and arrival_at > existing_departure
        )

        if overlaps:
            if same_vehicle:
                raise HTTPException(
                    status_code=400,
                    detail="Vehicle is already booked during this time."
                )

            if same_driver:
                raise HTTPException(
                    status_code=400,
                    detail="Driver is already booked during this time."
                )

    return vehicle, driver


def check_availability(
    db: Session,
    vehicle_id: int,
    driver_id: int,
    departure_at=None,
    arrival_at=None,
    exclude_assignment_id=None
):
    return check_schedule_conflicts(
        db,
        vehicle_id,
        driver_id,
        departure_at,
        arrival_at,
        exclude_assignment_id
    )


# --------------------------------------------------
# GET ACCESSIBLE ASSIGNMENT
# Administrator, Fleet Manager and Dispatcher can
# access all assignments.
# Driver can access only their own assignments.
# --------------------------------------------------

def get_accessible_assignment(
    db: Session,
    assignment_id: int,
    current_user: User
):
    assignment = db.query(Assignment).filter(
        Assignment.id == assignment_id
    ).first()

    if not assignment:
        raise HTTPException(
            status_code=404,
            detail="Assignment not found"
        )

    role = get_role(current_user)

    if role == UserRole.DRIVER.value:
        if assignment.driver_id != current_user.id:
            raise HTTPException(
                status_code=403,
                detail="You can only access your own assignments"
            )

    elif role in [
        UserRole.ADMINISTRATOR.value,
        UserRole.FLEET_MANAGER.value,
        UserRole.DISPATCHER.value
    ]:
        pass

    else:
        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    return assignment


# --------------------------------------------------
# GET ASSIGNMENTS
# --------------------------------------------------

@router.get("/")
def get_assignments(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Assignment)

    role = get_role(current_user)

    if role == UserRole.DRIVER.value:
        query = query.filter(
            Assignment.driver_id == current_user.id
        )

    elif role in [
        UserRole.ADMINISTRATOR.value,
        UserRole.FLEET_MANAGER.value,
        UserRole.DISPATCHER.value
    ]:
        pass

    else:
        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    assignments = query.order_by(
        Assignment.id.desc()
    ).all()

    result = []

    for assignment in assignments:
        vehicle = db.query(Vehicle).filter(
            Vehicle.id == assignment.vehicle_id
        ).first()

        driver = db.query(User).filter(
            User.id == assignment.driver_id
        ).first()

        result.append({
            "id": assignment.id,
            "vehicle_id": assignment.vehicle_id,
            "vehicle_number": (
                vehicle.registration_number if vehicle else "Unknown"
            ),
            "driver_id": assignment.driver_id,
            "driver_name": (
                driver.full_name if driver else "Unknown"
            ),
            "created_by": assignment.created_by,
            "assignment_date": str(assignment.assignment_date),
            "planned_departure_at": (
                assignment.planned_departure_at.isoformat()
                if assignment.planned_departure_at else None
            ),
            "expected_arrival_at": (
                assignment.expected_arrival_at.isoformat()
                if assignment.expected_arrival_at else None
            ),
            "starting_location": assignment.starting_location,
            "destination": assignment.destination,
            "status": assignment.status,
            "trip_status": assignment.trip_status,
            "notes": assignment.notes,
            "created_at": (
                str(assignment.created_at)
                if assignment.created_at else None
            ),
            "completed_at": (
                str(assignment.completed_at)
                if assignment.completed_at else None
            )
        })

    return {"assignments": result}


# --------------------------------------------------
# CREATE ASSIGNMENT
# --------------------------------------------------

@router.post("/", status_code=status.HTTP_201_CREATED)
def create_assignment(
    data: AssignmentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MANAGER_ROLES)
    )
):
    vehicle, driver = check_availability(
        db,
        data.vehicle_id,
        data.driver_id,
        data.planned_departure_at,
        data.expected_arrival_at
    )

    assignment = Assignment(
        **data.model_dump(),
        created_by=current_user.id,
        trip_status="Assigned",
        status="Active"
    )

    db.add(assignment)

    vehicle.assigned_driver_id = driver.id

    db.flush()

    sync_vehicle_status(db, vehicle.id)

    notify_assignment_users(
        db,
        assignment,
        "New Assignment",
        f"You have received a new assignment for vehicle {vehicle.registration_number}.",
        "Assignment"
    )

    db.commit()
    db.refresh(assignment)

    return {
        "message": "Trip scheduled successfully",
        "assignment_id": assignment.id
    }


# --------------------------------------------------
# UPDATE ASSIGNMENT
# --------------------------------------------------

@router.put("/{assignment_id}")
def update_assignment(
    assignment_id: int,
    data: AssignmentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MANAGER_ROLES)
    )
):
    assignment = get_accessible_assignment(
        db,
        assignment_id,
        current_user
    )

    if assignment.status not in ACTIVE_STATUSES:
        raise HTTPException(
            status_code=400,
            detail="Only active assignments can be updated"
        )

    update_data = data.model_dump(exclude_unset=True)

    new_vehicle_id = update_data.get(
        "vehicle_id", assignment.vehicle_id
    )

    new_driver_id = update_data.get(
        "driver_id", assignment.driver_id
    )

    new_departure = update_data.get(
        "planned_departure_at", assignment.planned_departure_at
    )

    new_arrival = update_data.get(
        "expected_arrival_at", assignment.expected_arrival_at
    )

    if (
        "planned_departure_at" in update_data
        or "expected_arrival_at" in update_data
    ):
        if not new_departure or not new_arrival:
            raise HTTPException(
                status_code=400,
                detail="Both departure and arrival times are required when updating the schedule."
            )

    vehicle, driver = check_availability(
        db,
        new_vehicle_id,
        new_driver_id,
        new_departure,
        new_arrival,
        exclude_assignment_id=assignment.id
    )

    old_vehicle = db.query(Vehicle).filter(
        Vehicle.id == assignment.vehicle_id
    ).first()

    old_vehicle_id = assignment.vehicle_id
    old_driver_id = assignment.driver_id

    for key, value in update_data.items():
        setattr(assignment, key, value)

    if old_vehicle and old_vehicle_id != new_vehicle_id:
        if old_vehicle.assigned_driver_id == old_driver_id:
            old_vehicle.assigned_driver_id = None

    vehicle.assigned_driver_id = driver.id

    db.flush()

    if old_vehicle and old_vehicle_id != new_vehicle_id:
        sync_vehicle_status(db, old_vehicle_id)

    sync_vehicle_status(db, new_vehicle_id)

    if old_driver_id != new_driver_id:
        create_notifications_for_users(
            db=db,
            user_ids=[old_driver_id, new_driver_id],
            title="Assignment Updated",
            message="An assignment has been updated. Please check your assignments.",
            notification_type="Assignment"
        )

    db.commit()

    return {
        "message": "Assignment updated successfully"
    }


# --------------------------------------------------
# MARK ASSIGNMENT IN TRANSIT
# --------------------------------------------------

@router.patch("/{assignment_id}/in-transit")
def mark_in_transit(
    assignment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    assignment = get_accessible_assignment(
        db, assignment_id, current_user
    )

    if assignment.status not in ACTIVE_STATUSES:
        raise HTTPException(
            status_code=400,
            detail="Assignment is not active"
        )

    assignment.status = "In Progress"
    assignment.trip_status = "In Transit"

    notify_assignment_users(
        db,
        assignment,
        "Trip Started",
        f"Vehicle assignment #{assignment.id} is now In Transit.",
        "Trip"
    )

    db.commit()

    return {
        "message": "Trip marked as In Transit"
    }


# --------------------------------------------------
# MARK ASSIGNMENT DELIVERED
# --------------------------------------------------

@router.patch("/{assignment_id}/delivered")
def mark_delivered(
    assignment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    assignment = get_accessible_assignment(
        db, assignment_id, current_user
    )

    if assignment.status not in ACTIVE_STATUSES:
        raise HTTPException(
            status_code=400,
            detail="Assignment is not active"
        )

    assignment.status = "Completed"
    assignment.trip_status = "Delivered"
    assignment.completed_at = datetime.now(timezone.utc)

    vehicle = db.query(Vehicle).filter(
        Vehicle.id == assignment.vehicle_id
    ).first()

    if vehicle and vehicle.assigned_driver_id == assignment.driver_id:
        vehicle.assigned_driver_id = None

    db.flush()

    if vehicle:
        sync_vehicle_status(db, vehicle.id)

    notify_assignment_users(
        db,
        assignment,
        "Trip Delivered",
        f"Assignment #{assignment.id} has been delivered successfully.",
        "Trip"
    )

    db.commit()

    return {
        "message": "Trip delivered successfully"
    }


# --------------------------------------------------
# COMPLETE ASSIGNMENT
# --------------------------------------------------

@router.patch("/{assignment_id}/complete")
def complete_assignment(
    assignment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MANAGER_ROLES)
    )
):
    assignment = get_accessible_assignment(
        db,
        assignment_id,
        current_user
    )

    if assignment.status not in ACTIVE_STATUSES:
        raise HTTPException(
            status_code=400,
            detail="Assignment is not active"
        )

    assignment.status = "Completed"
    assignment.trip_status = "Delivered"
    assignment.completed_at = datetime.now(timezone.utc)

    vehicle = db.query(Vehicle).filter(
        Vehicle.id == assignment.vehicle_id
    ).first()

    if vehicle and vehicle.assigned_driver_id == assignment.driver_id:
        vehicle.assigned_driver_id = None

    db.flush()

    if vehicle:
        sync_vehicle_status(db, vehicle.id)

    notify_assignment_users(
        db,
        assignment,
        "Assignment Completed",
        f"Assignment #{assignment.id} has been completed successfully.",
        "Assignment"
    )

    db.commit()

    return {
        "message": "Assignment completed successfully"
    }


# --------------------------------------------------
# CANCEL ASSIGNMENT
# --------------------------------------------------

@router.patch("/{assignment_id}/cancel")
def cancel_assignment(
    assignment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(
        require_roles(*MANAGER_ROLES)
    )
):
    assignment = get_accessible_assignment(
        db,
        assignment_id,
        current_user
    )

    if assignment.status not in ACTIVE_STATUSES:
        raise HTTPException(
            status_code=400,
            detail="Assignment is not active"
        )

    assignment.status = "Cancelled"
    assignment.trip_status = "Cancelled"

    vehicle = db.query(Vehicle).filter(
        Vehicle.id == assignment.vehicle_id
    ).first()

    if vehicle and vehicle.assigned_driver_id == assignment.driver_id:
        vehicle.assigned_driver_id = None

    db.flush()

    if vehicle:
        sync_vehicle_status(db, vehicle.id)

    notify_assignment_users(
        db,
        assignment,
        "Assignment Cancelled",
        f"Assignment #{assignment.id} has been cancelled.",
        "Assignment"
    )

    db.commit()

    return {
        "message": "Assignment cancelled successfully"
    }