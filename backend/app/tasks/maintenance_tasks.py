"""Automatic Vehicle Maintenance Reminder Celery Tasks."""

from datetime import date, datetime, timedelta, timezone

from app.core.logging_config import celery_logger
from app.tasks.base import FleetFlowBaseTask
from app.tasks.celery_app import celery_app, is_broker_reachable


def execute_maintenance_reminder_scan(db, dispatch_async_email: bool = True) -> dict:
    """Core DB scan logic for maintenance reminders and overdue ticket promotion."""
    from app.models import MaintenanceRecord, Notification, User, Vehicle
    from app.services.notification_service import create_notification

    today = date.today()
    twelve_hours_ago = datetime.now(timezone.utc) - timedelta(hours=12)

    records = (
        db.query(MaintenanceRecord)
        .filter(MaintenanceRecord.status.in_(["Scheduled", "Overdue"]))
        .all()
    )

    alerts_generated = 0
    overdue_marked = 0
    emails_queued = 0

    manager_emails = [
        u.email
        for u in db.query(User)
        .filter(User.role.in_(["Fleet Manager", "Administrator"]), User.is_active == True)  # noqa: E712
        .all()
        if u.email
    ]

    for rec in records:
        days_left = (rec.scheduled_date - today).days
        if days_left < 0 and rec.status != "Overdue":
            rec.status = "Overdue"
            overdue_marked += 1

        if days_left <= 3:
            existing_recent = (
                db.query(Notification)
                .filter(
                    Notification.related_entity_type == "maintenance",
                    Notification.related_entity_id == rec.id,
                    Notification.category == "Maintenance Alert",
                    Notification.created_at >= twelve_hours_ago,
                )
                .first()
            )
            if existing_recent:
                continue

            veh = db.query(Vehicle).filter(Vehicle.id == rec.vehicle_id).first()
            v_code = veh.vehicle_code if veh else f"Vehicle#{rec.vehicle_id}"
            severity = "critical" if days_left < 0 else "warning"
            title = f"Maintenance Due: {v_code} ({rec.category})"
            message = (
                f"Ticket {rec.maintenance_code} for {v_code} is {rec.status} "
                f"(scheduled {rec.scheduled_date}, service center: {rec.service_center})."
            )

            create_notification(
                db,
                category="Maintenance Alert",
                title=title,
                message=message,
                severity=severity,
                channel="Push",
                target_role="Fleet Manager",
                related_entity_type="maintenance",
                related_entity_id=rec.id,
            )
            alerts_generated += 1

            if dispatch_async_email and manager_emails and is_broker_reachable(0.5):
                from app.tasks.notification_tasks import send_email_notification_task

                for email_addr in manager_emails[:2]:
                    send_email_notification_task.delay(
                        recipient_email=email_addr,
                        subject=title,
                        body=message,
                        category="Maintenance Alert",
                        severity=severity,
                        target_role="Fleet Manager",
                    )
                    emails_queued += 1

    # Also check vehicles exceeding 10,000 km since last service with no open ticket
    vehicles = db.query(Vehicle).all()
    open_vehicle_ids = {r.vehicle_id for r in records}
    threshold_alerts = 0

    for v in vehicles:
        km_since_service = max(0.0, (v.odometer_km or 0.0) - (v.last_service_odometer_km or 0.0))
        if km_since_service >= 10000 and v.id not in open_vehicle_ids:
            existing_veh_alert = (
                db.query(Notification)
                .filter(
                    Notification.related_entity_type == "vehicle_service_interval",
                    Notification.related_entity_id == v.id,
                    Notification.created_at >= twelve_hours_ago,
                )
                .first()
            )
            if existing_veh_alert:
                continue

            create_notification(
                db,
                category="Maintenance Alert",
                title=f"Service Interval Reached: {v.vehicle_code}",
                message=f"{v.vehicle_code} ({v.registration_number}) logged {int(km_since_service):,} km since last service.",
                severity="warning",
                channel="Push",
                target_role="Fleet Manager",
                related_entity_type="vehicle_service_interval",
                related_entity_id=v.id,
            )
            alerts_generated += 1
            threshold_alerts += 1

    db.commit()
    return {
        "scanned_records": len(records),
        "overdue_marked": overdue_marked,
        "alerts_generated": alerts_generated,
        "threshold_alerts": threshold_alerts,
        "emails_queued": emails_queued,
        "checked_at": datetime.now(timezone.utc).isoformat(),
    }


@celery_app.task(
    name="fleetflow.scan_maintenance_reminders",
    base=FleetFlowBaseTask,
    bind=True,
)
def scan_maintenance_reminders_task(self) -> dict:
    """Periodic Celery Beat task checking upcoming/overdue maintenance and notifying managers."""
    with self.db_session() as db:
        result = execute_maintenance_reminder_scan(db, dispatch_async_email=True)
        celery_logger.info("Maintenance reminder scan completed: %s", result)
        return result
