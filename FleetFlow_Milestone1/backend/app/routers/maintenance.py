from datetime import datetime

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.dependencies import require_roles
from app.models import MaintenanceSchedule, MaintenanceStatus, User, UserRole, Vehicle, VehicleStatus
from app.notification_delivery import create_notifications, operations_recipient_ids
from app.schemas import MaintenanceCreate, MaintenanceOut, MaintenanceUpdate

router = APIRouter(prefix="/api/maintenance", tags=["Maintenance"])
MANAGEMENT_ROLES = (UserRole.administrator, UserRole.fleet_manager)
STATUS_TRANSITIONS = {
    MaintenanceStatus.scheduled: {MaintenanceStatus.in_progress, MaintenanceStatus.cancelled},
    MaintenanceStatus.in_progress: {MaintenanceStatus.completed},
    MaintenanceStatus.completed: set(),
    MaintenanceStatus.cancelled: set(),
}


def _serialize(schedule: MaintenanceSchedule) -> dict:
    return {
        "id": schedule.id,
        "vehicle_id": schedule.vehicle_id,
        "vehicle_code": schedule.vehicle.vehicle_id,
        "registration_number": schedule.vehicle.registration_number,
        "vehicle_type": schedule.vehicle.vehicle_type,
        "service_type": schedule.service_type,
        "scheduled_at": schedule.scheduled_at,
        "notes": schedule.notes,
        "status": schedule.status,
        "completed_at": schedule.completed_at,
        "created_at": schedule.created_at,
        "updated_at": schedule.updated_at,
    }


def _schedule_or_404(db: Session, schedule_id: int) -> MaintenanceSchedule:
    schedule = (
        db.query(MaintenanceSchedule)
        .options(joinedload(MaintenanceSchedule.vehicle))
        .filter(MaintenanceSchedule.id == schedule_id)
        .first()
    )
    if not schedule:
        raise HTTPException(status_code=404, detail="Maintenance schedule not found")
    return schedule


@router.get("", response_model=list[MaintenanceOut])
def list_schedules(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGEMENT_ROLES)),
):
    schedules = (
        db.query(MaintenanceSchedule)
        .options(joinedload(MaintenanceSchedule.vehicle))
        .order_by(MaintenanceSchedule.scheduled_at.asc(), MaintenanceSchedule.id.asc())
        .all()
    )
    return [_serialize(schedule) for schedule in schedules]


@router.post("", response_model=MaintenanceOut, status_code=status.HTTP_201_CREATED)
def create_schedule(
    payload: MaintenanceCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGEMENT_ROLES)),
):
    vehicle = db.query(Vehicle).filter(Vehicle.id == payload.vehicle_id).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")
    service_type = payload.service_type.strip()
    if len(service_type) < 2:
        raise HTTPException(status_code=422, detail="Service type must contain at least two non-space characters")

    schedule = MaintenanceSchedule(
        **{**payload.model_dump(), "service_type": service_type, "notes": payload.notes.strip() if payload.notes else None},
        created_by_user_id=user.id,
    )
    db.add(schedule)
    db.commit()
    result = _serialize(_schedule_or_404(db, schedule.id))
    recipients = operations_recipient_ids(db)
    if result["vehicle_id"]:
        driver_id = db.query(Vehicle.assigned_driver_id).filter(Vehicle.id == result["vehicle_id"]).scalar()
        if driver_id:
            recipients.add(driver_id)
    create_notifications(
        db, recipients, "maintenance_alert", "Maintenance scheduled",
        f"{result['service_type']} is scheduled for vehicle {result['vehicle_code']} "
        f"on {result['scheduled_at'].strftime('%Y-%m-%d %H:%M')}.",
        "/maintenance", background_tasks=background_tasks,
    )
    return result


@router.patch("/{schedule_id}", response_model=MaintenanceOut)
def update_schedule(
    schedule_id: int,
    payload: MaintenanceUpdate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGEMENT_ROLES)),
):
    schedule = _schedule_or_404(db, schedule_id)
    previous_status = schedule.status
    changes = payload.model_dump(exclude_unset=True)
    requested_status = changes.pop("status", None)
    if "status" in payload.model_fields_set and requested_status is None:
        raise HTTPException(status_code=422, detail="Status cannot be empty")
    if "service_type" in changes:
        if changes["service_type"] is None or len(changes["service_type"].strip()) < 2:
            raise HTTPException(status_code=422, detail="Service type must contain at least two non-space characters")
        changes["service_type"] = changes["service_type"].strip()
    if "scheduled_at" in changes and changes["scheduled_at"] is None:
        raise HTTPException(status_code=422, detail="Scheduled date cannot be empty")
    if "notes" in changes and changes["notes"] is not None:
        changes["notes"] = changes["notes"].strip() or None

    if schedule.status in {MaintenanceStatus.completed, MaintenanceStatus.cancelled} and changes:
        raise HTTPException(status_code=409, detail="Completed or cancelled maintenance cannot be edited")
    if schedule.status == MaintenanceStatus.in_progress and {"service_type", "scheduled_at"} & changes.keys():
        raise HTTPException(status_code=409, detail="Service details cannot be changed while maintenance is in progress")

    for field, value in changes.items():
        setattr(schedule, field, value)

    if requested_status is not None and requested_status != schedule.status:
        if requested_status not in STATUS_TRANSITIONS[schedule.status]:
            raise HTTPException(
                status_code=409,
                detail=f"Maintenance cannot move from {schedule.status.value} to {requested_status.value}",
            )
        if requested_status == MaintenanceStatus.in_progress:
            if schedule.vehicle.status == VehicleStatus.in_transit:
                raise HTTPException(status_code=409, detail="A vehicle in transit cannot start maintenance")
            active_schedule = db.query(MaintenanceSchedule).filter(
                MaintenanceSchedule.vehicle_id == schedule.vehicle_id,
                MaintenanceSchedule.status == MaintenanceStatus.in_progress,
                MaintenanceSchedule.id != schedule.id,
            ).first()
            if active_schedule:
                raise HTTPException(status_code=409, detail="This vehicle already has maintenance in progress")
            schedule.vehicle.status = VehicleStatus.maintenance
        elif requested_status == MaintenanceStatus.completed:
            schedule.completed_at = datetime.utcnow()
            if schedule.vehicle.status == VehicleStatus.maintenance:
                schedule.vehicle.status = VehicleStatus.active
        schedule.status = requested_status

    db.commit()
    result = _serialize(_schedule_or_404(db, schedule.id))
    if requested_status is not None and requested_status != previous_status:
        recipients = operations_recipient_ids(db)
        if schedule.vehicle.assigned_driver_id:
            recipients.add(schedule.vehicle.assigned_driver_id)
        create_notifications(
            db, recipients, "maintenance_alert", "Maintenance status updated",
            f"{result['service_type']} for vehicle {result['vehicle_code']} is now {result['status'].value}.",
            "/maintenance", background_tasks=background_tasks,
        )
    return result
