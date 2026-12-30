from datetime import datetime
from zoneinfo import ZoneInfo

from app.celery_app import celery_app
from app.core.database import SessionLocal
from app.core.notification_service import create_notification

from app.models.notification import Notification
from app.models.user import User


NOTIFICATION_ROLES = [
    "Fleet Manager",
    "Dispatcher"
]


def send_notification_once(db, user_ids, title, message):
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
            notification_type="Driver Licence"
        )

        created_count += 1

    return created_count


@celery_app.task(name="drivers.check_licence_expiry")
def check_driver_licence_expiry():

    db = SessionLocal()

    try:
        today = datetime.now(
            ZoneInfo("Asia/Kolkata")
        ).date()

        drivers = db.query(User).filter(
            User.role == "Driver",
            User.is_active == True,
            User.license_number.isnot(None),
            User.license_expiry_date.isnot(None)
        ).all()

        recipients = db.query(User.id).filter(
            User.role.in_(NOTIFICATION_ROLES),
            User.is_active == True
        ).all()

        manager_dispatcher_ids = {
            user[0] for user in recipients
        }

        notifications_created = 0
        checked_drivers = 0

        for driver in drivers:

            checked_drivers += 1

            expiry_date = driver.license_expiry_date
            days_remaining = (expiry_date - today).days

            title = None
            alert_message = None

            if days_remaining == 30:
                title = "Driver Licence Expiring Soon"
                alert_message = (
                    f"Driver {driver.full_name}'s licence "
                    f"will expire in 30 days on {expiry_date}."
                )

            elif days_remaining == 7:
                title = "Urgent Driver Licence Expiry Reminder"
                alert_message = (
                    f"Driver {driver.full_name}'s licence "
                    f"will expire in 7 days on {expiry_date}. "
                    f"Please arrange renewal."
                )

            elif days_remaining == 0:
                title = "Driver Licence Expires Today"
                alert_message = (
                    f"Driver {driver.full_name}'s licence "
                    f"expires today ({expiry_date})."
                )

            elif days_remaining == -1:
                title = "Driver Licence Expired"
                alert_message = (
                    f"Driver {driver.full_name}'s licence "
                    f"expired on {expiry_date}. "
                    f"Renewal is required."
                )

            if not title:
                continue

            # Fleet Managers and Dispatchers receive
            # alerts for all drivers.
            user_ids = set(manager_dispatcher_ids)

            # The driver receives only their own alert.
            user_ids.add(driver.id)

            notifications_created += send_notification_once(
                db=db,
                user_ids=user_ids,
                title=title,
                message=alert_message
            )

        db.commit()

        return {
            "checked_drivers": checked_drivers,
            "notifications_created": notifications_created
        }

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()