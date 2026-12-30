from datetime import date, timedelta

from app.celery_app import celery_app
from app.core.database import SessionLocal
from app.core.notification_service import create_notification

from app.models.maintenance import Maintenance
from app.models.notification import Notification
from app.models.user import User
from app.models.vehicle import Vehicle


NOTIFICATION_ROLES = [
    "Administrator",
    "Fleet Manager"
]


def get_notification_recipients(db, vehicle_id):
    user_ids = set()

    managers = db.query(User.id).filter(
        User.role.in_(NOTIFICATION_ROLES),
        User.is_active == True
    ).all()

    for manager in managers:
        user_ids.add(manager[0])

    vehicle = db.query(Vehicle).filter(
        Vehicle.id == vehicle_id
    ).first()

    if vehicle and vehicle.assigned_driver_id:
        driver = db.query(User).filter(
            User.id == vehicle.assigned_driver_id,
            User.is_active == True
        ).first()

        if driver:
            user_ids.add(driver.id)

    return user_ids


def send_notification_once(
    db,
    user_ids,
    title,
    message
):
    created_count = 0

    for user_id in user_ids:

        existing = db.query(Notification).filter(
            Notification.user_id == user_id,
            Notification.title == title,
            Notification.message == message
        ).first()

        if existing:
            continue

        create_notification(
            db=db,
            user_id=user_id,
            title=title,
            message=message,
            notification_type="Maintenance"
        )

        created_count += 1

    return created_count


@celery_app.task(name="maintenance.send_upcoming_reminders")
def send_upcoming_maintenance_reminders():

    db = SessionLocal()

    try:
        today = date.today()
        reminder_date = today + timedelta(days=7)

        records = db.query(Maintenance).filter(
            Maintenance.status == "Scheduled",
            Maintenance.service_date >= today,
            Maintenance.service_date <= reminder_date
        ).all()

        notifications_created = 0

        for record in records:

            recipients = get_notification_recipients(
                db,
                record.vehicle_id
            )

            message = (
                f"Maintenance {record.maintenance_number} "
                f"for vehicle ID {record.vehicle_id} "
                f"is scheduled on {record.service_date}."
            )

            notifications_created += send_notification_once(
                db,
                recipients,
                "Upcoming Maintenance Reminder",
                message
            )

        db.commit()

        return {
            "checked_records": len(records),
            "notifications_created": notifications_created
        }

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()


@celery_app.task(name="maintenance.send_overdue_alerts")
def send_overdue_maintenance_alerts():

    db = SessionLocal()

    try:
        today = date.today()

        records = db.query(Maintenance).filter(
            Maintenance.status == "Scheduled",
            Maintenance.service_date < today
        ).all()

        notifications_created = 0

        for record in records:

            recipients = get_notification_recipients(
                db,
                record.vehicle_id
            )

            message = (
                f"Maintenance {record.maintenance_number} "
                f"for vehicle ID {record.vehicle_id} "
                f"was scheduled on {record.service_date} "
                f"and is now overdue."
            )

            notifications_created += send_notification_once(
                db,
                recipients,
                "Overdue Maintenance Alert",
                message
            )

        db.commit()

        return {
            "checked_records": len(records),
            "notifications_created": notifications_created
        }

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()