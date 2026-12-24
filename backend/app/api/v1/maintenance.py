"""Vehicle Maintenance Module: Scheduling, Service History, Health Reports, Alerts & Inspections."""

from datetime import date
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user, require_roles
from app.models import MaintenanceRecord, User, Vehicle
from app.schemas.domain import MaintenanceCreate, MaintenanceUpdate
from app.services.notification_service import create_notification
from app.tasks.celery_app import is_broker_reachable
from app.tasks.maintenance_tasks import execute_maintenance_reminder_scan, scan_maintenance_reminders_task

router = APIRouter(prefix="/maintenance", tags=["Vehicle Maintenance"])

CATEGORIES = ("Oil Change", "Tire Replacement", "Engine Service", "Brake Service", "General Inspection")


def _serialize_record(m: MaintenanceRecord, vehicle: Optional[Vehicle]) -> dict:
    return {
        "id": m.id,
        "maintenance_code": m.maintenance_code,
        "vehicle_id": m.vehicle_id,
        "vehicle_code": vehicle.vehicle_code if vehicle else None,
        "registration_number": vehicle.registration_number if vehicle else None,
        "vehicle_type": vehicle.vehicle_type if vehicle else None,
        "category": m.category,
        "severity": m.severity,
        "status": m.status,
        "scheduled_date": str(m.scheduled_date),
        "completed_date": str(m.completed_date) if m.completed_date else None,
        "odometer_at_service": m.odometer_at_service,
        "cost_inr": m.cost_inr,
        "service_center": m.service_center,
        "technician_notes": m.technician_notes,
        "inspection_passed": m.inspection_passed,
        "created_at": m.created_at.isoformat() if m.created_at else None,
    }


@router.get("")
def list_maintenance(
    status: Optional[str] = None,
    category: Optional[str] = None,
    vehicle_id: Optional[int] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(MaintenanceRecord)
    if status:
        query = query.filter(MaintenanceRecord.status == status)
    if category:
        query = query.filter(MaintenanceRecord.category == category)
    if vehicle_id:
        query = query.filter(MaintenanceRecord.vehicle_id == vehicle_id)

    total = query.count()
    items = query.order_by(MaintenanceRecord.scheduled_date.desc()).offset((page - 1) * page_size).limit(page_size).all()
    vehicles = {v.id: v for v in db.query(Vehicle).all()}

    all_recs = db.query(MaintenanceRecord).all()
    return {
        "total": total,
        "categories": list(CATEGORIES),
        "summary": {
            "total_records": len(all_recs),
            "scheduled": sum(1 for r in all_recs if r.status == "Scheduled"),
            "in_progress": sum(1 for r in all_recs if r.status == "In Progress"),
            "overdue": sum(1 for r in all_recs if r.status == "Overdue"),
            "completed": sum(1 for r in all_recs if r.status == "Completed"),
            "total_cost_inr": round(sum(r.cost_inr for r in all_recs), 0),
        },
        "items": [_serialize_record(m, vehicles.get(m.vehicle_id)) for m in items],
    }


@router.post("", status_code=201)
def schedule_maintenance(
    payload: MaintenanceCreate,
    current_user: User = Depends(require_roles("Administrator", "Fleet Manager", "Dispatcher")),
    db: Session = Depends(get_db),
):
    if payload.category not in CATEGORIES:
        raise HTTPException(status_code=400, detail=f"Invalid category. Choose from: {', '.join(CATEGORIES)}")

    vehicle = db.query(Vehicle).filter(Vehicle.id == payload.vehicle_id).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found.")

    count = db.query(MaintenanceRecord).count() + 1
    status_val = "Overdue" if payload.scheduled_date < date.today() else "Scheduled"

    record = MaintenanceRecord(
        maintenance_code=f"MNT-{2000 + count}",
        vehicle_id=vehicle.id,
        category=payload.category,
        severity=payload.severity,
        status=status_val,
        scheduled_date=payload.scheduled_date,
        odometer_at_service=vehicle.odometer_km,
        cost_inr=payload.cost_inr,
        service_center=payload.service_center,
        technician_notes=payload.technician_notes,
    )
    if payload.severity in ("Urgent", "Critical"):
        vehicle.current_status = "Maintenance"

    db.add(record)
    db.commit()
    db.refresh(record)

    create_notification(
        db,
        category="Maintenance Alert",
        title=f"Maintenance Scheduled: {vehicle.vehicle_code}",
        message=f"{payload.category} ({payload.severity}) scheduled on {payload.scheduled_date} at {payload.service_center}.",
        severity="warning" if payload.severity in ("Urgent", "Critical") else "info",
        channel="Push",
        target_role="Fleet Manager",
        related_entity_type="maintenance",
        related_entity_id=record.id,
    )
    return _serialize_record(record, vehicle)


@router.patch("/{record_id}")
def update_maintenance(
    record_id: int,
    payload: MaintenanceUpdate,
    current_user: User = Depends(require_roles("Administrator", "Fleet Manager")),
    db: Session = Depends(get_db),
):
    record = db.query(MaintenanceRecord).filter(MaintenanceRecord.id == record_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Maintenance record not found.")

    vehicle = db.query(Vehicle).filter(Vehicle.id == record.vehicle_id).first()
    for field in ("status", "severity", "scheduled_date", "completed_date", "cost_inr", "technician_notes", "inspection_passed"):
        val = getattr(payload, field)
        if val is not None:
            setattr(record, field, val)

    if payload.status == "Completed":
        record.completed_date = payload.completed_date or date.today()
        if record.inspection_passed is None:
            record.inspection_passed = True
        if vehicle:
            vehicle.last_service_date = record.completed_date
            vehicle.last_service_odometer_km = vehicle.odometer_km
            vehicle.health_score = min(99.0, max(vehicle.health_score or 85.0, 94.0))
            if vehicle.current_status == "Maintenance":
                vehicle.current_status = "Available"
    elif payload.status == "In Progress" and vehicle:
        vehicle.current_status = "Maintenance"

    db.commit()
    db.refresh(record)
    return _serialize_record(record, vehicle)


@router.get("/health-reports")
def vehicle_health_reports(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    vehicles = db.query(Vehicle).order_by(Vehicle.health_score.asc()).all()
    return {
        "items": [
            {
                "vehicle_id": v.id,
                "vehicle_code": v.vehicle_code,
                "registration_number": v.registration_number,
                "vehicle_type": v.vehicle_type,
                "health_score": round(v.health_score or 90.0, 1),
                "odometer_km": round(v.odometer_km or 0.0, 1),
                "last_service_date": str(v.last_service_date) if v.last_service_date else None,
                "km_since_service": round(max(0.0, (v.odometer_km or 0.0) - (v.last_service_odometer_km or 0.0)), 1),
                "condition": "Critical" if (v.health_score or 90) < 75 else ("Watch" if (v.health_score or 90) < 86 else "Optimal"),
            }
            for v in vehicles
        ]
    }


@router.post("/scan-reminders")
def trigger_maintenance_reminder_scan(
    current_user: User = Depends(require_roles("Administrator", "Fleet Manager")),
    db: Session = Depends(get_db),
):
    """Run maintenance reminder scan asynchronously via Celery when Redis is online, else in-process."""
    if is_broker_reachable(0.5):
        task = scan_maintenance_reminders_task.delay()
        return {
            "queued": True,
            "mode": "celery",
            "task_id": task.id,
            "task_name": scan_maintenance_reminders_task.name,
        }
    result = execute_maintenance_reminder_scan(db, dispatch_async_email=False)
    return {"queued": False, "mode": "in-process-fallback", **result}
