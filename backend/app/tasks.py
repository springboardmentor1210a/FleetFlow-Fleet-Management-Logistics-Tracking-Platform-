"""Background operational monitoring tasks."""

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from .celery_app import celery_app
from .database import SessionLocal
from .models import (
    BackgroundJobRun, DeliveryNotification, MaintenanceRecord, OperationalAlert,
    Shipment, ShipmentStatusEvent, Trip, Vehicle,
)


def record_job_run(job_name, operation):
    """Record the outcome of an operational job for the dashboard."""
    with SessionLocal() as db:
        run = BackgroundJobRun(job_name=job_name, status="running")
        db.add(run)
        db.commit()
        run_id = run.run_id
    try:
        result = operation()
    except Exception:
        with SessionLocal() as db:
            run = db.get(BackgroundJobRun, run_id)
            run.status = "failed"
            run.finished_at = datetime.now(timezone.utc)
            run.summary = "Job failed. Review the Celery worker output."
            db.commit()
        raise
    with SessionLocal() as db:
        run = db.get(BackgroundJobRun, run_id)
        run.status = "completed"
        run.finished_at = datetime.now(timezone.utc)
        run.summary = ", ".join(f"{key}: {value}" for key, value in result.items())[:300]
        db.commit()
    return result


@celery_app.task(name="app.tasks.refresh_maintenance_alerts")
def refresh_maintenance_alerts() -> dict[str, int]:
    return record_job_run("Maintenance alerts", _refresh_maintenance_alerts)


def _refresh_maintenance_alerts() -> dict[str, int]:
    """Refresh overdue, due-today, and upcoming maintenance alerts."""
    today = datetime.now(ZoneInfo("Asia/Kolkata")).date()
    active_alerts: dict[str, tuple[str, str, str]] = {}
    with SessionLocal() as db:
        records = db.execute(
            select(MaintenanceRecord, Vehicle.registration_no)
            .join(Vehicle, Vehicle.vehicle_id == MaintenanceRecord.vehicle_id)
            .where(MaintenanceRecord.status == "scheduled")
        ).all()
        for record, registration in records:
            if record.scheduled_date < today:
                kind, severity, title = "overdue", "critical", "Maintenance is overdue"
                description = f"{registration}: {record.service_type} was scheduled for {record.scheduled_date.isoformat()}."
            elif record.scheduled_date == today:
                kind, severity, title = "due-today", "warning", "Maintenance is due today"
                description = f"{registration}: {record.service_type} is scheduled for today."
            elif record.scheduled_date <= today + timedelta(days=7):
                kind, severity, title = "upcoming", "info", "Maintenance is coming up"
                description = f"{registration}: {record.service_type} is scheduled for {record.scheduled_date.isoformat()}."
            else:
                continue
            active_alerts[f"maintenance:{record.maintenance_id}:{kind}"] = (severity, title, description)

        existing = {alert.alert_key: alert for alert in db.scalars(select(OperationalAlert)).all()}
        for key, alert in existing.items():
            alert.is_active = key in active_alerts
        for key, (severity, title, description) in active_alerts.items():
            alert = existing.get(key)
            if alert is None:
                db.add(OperationalAlert(alert_key=key, severity=severity, title=title, description=description, is_active=True))
            else:
                alert.severity = severity
                alert.title = title
                alert.description = description
                alert.is_active = True
        db.commit()
    return {"active_alerts": len(active_alerts)}


@celery_app.task(name="app.tasks.refresh_delivery_notifications")
def refresh_delivery_notifications() -> dict[str, int]:
    return record_job_run("Delivery notifications", _refresh_delivery_notifications)


def _refresh_delivery_notifications() -> dict[str, int]:
    """Create one dispatcher notice and one assigned-driver notice per status event."""
    with SessionLocal() as db:
        events = db.execute(
            select(ShipmentStatusEvent, Shipment.tracking_number, Trip.driver_id)
            .join(Shipment, Shipment.shipment_id == ShipmentStatusEvent.shipment_id)
            .outerjoin(Trip, Trip.shipment_id == Shipment.shipment_id)
        ).all()
        notices = []
        for event, tracking_number, driver_id in events:
            label = event.status.replace("_", " ").title()
            common = {
                "shipment_id": event.shipment_id,
                "title": f"{tracking_number} · {label}",
                "description": f"Shipment {tracking_number} status changed to {label}.",
            }
            notices.append({**common, "notification_key": f"event:{event.event_id}:dispatcher", "audience": "dispatcher", "driver_id": None})
            if driver_id is not None:
                notices.append({**common, "notification_key": f"event:{event.event_id}:driver:{driver_id}", "audience": "driver", "driver_id": driver_id})
        if not notices:
            return {"notifications_created": 0}
        statement = insert(DeliveryNotification).values(notices).on_conflict_do_nothing(index_elements=["notification_key"])
        result = db.execute(statement)
        db.commit()
        return {"notifications_created": max(0, result.rowcount or 0)}
