import json
import logging
import smtplib
from datetime import datetime, timezone
from email.message import EmailMessage
from typing import Callable

import requests
from fastapi import BackgroundTasks
from sqlalchemy.orm import Session

from app.config import settings
from app.database import SessionLocal
from app.models import Notification, NotificationPreference, PushSubscription, User, UserRole

logger = logging.getLogger(__name__)


def operations_recipient_ids(db: Session) -> set[int]:
    return {
        row[0] for row in db.query(User.id).filter(
            User.role.in_((UserRole.administrator, UserRole.fleet_manager, UserRole.dispatcher)),
            User.is_active.is_(True),
        ).all()
    }


def _send_email(user: User, title: str, message: str) -> str:
    if not settings.smtp_host or not settings.smtp_from_email:
        return "not_configured"
    email = EmailMessage()
    email["Subject"] = f"FleetFlow: {title}"
    email["From"] = settings.smtp_from_email
    email["To"] = user.email
    email.set_content(message)
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as smtp:
        if settings.smtp_use_tls:
            smtp.starttls()
        if settings.smtp_username:
            smtp.login(settings.smtp_username, settings.smtp_password)
        smtp.send_message(email)
    return "sent"


def _send_sms(user: User, title: str, message: str) -> str:
    if not settings.twilio_account_sid or not settings.twilio_auth_token or not settings.twilio_from_number:
        return "not_configured"
    if not user.phone_number:
        return "missing_phone_number"
    response = requests.post(
        f"https://api.twilio.com/2010-04-01/Accounts/{settings.twilio_account_sid}/Messages.json",
        auth=(settings.twilio_account_sid, settings.twilio_auth_token),
        data={"From": settings.twilio_from_number, "To": user.phone_number, "Body": f"{title}: {message}"},
        timeout=10,
    )
    response.raise_for_status()
    return "sent"


def _send_push(subscription: PushSubscription, title: str, message: str) -> str:
    if not settings.vapid_public_key or not settings.vapid_private_key:
        return "not_configured"
    from pywebpush import webpush

    webpush(
        subscription_info={
            "endpoint": subscription.endpoint,
            "keys": {"p256dh": subscription.p256dh_key, "auth": subscription.auth_key},
        },
        data=json.dumps({"title": title, "body": message, "url": "/notifications"}),
        vapid_private_key=settings.vapid_private_key,
        vapid_claims={"sub": settings.vapid_subject},
        timeout=10,
    )
    return "sent"


def create_notifications(
    db: Session,
    recipient_ids: set[int] | list[int],
    category: str,
    title: str,
    message: str,
    link_url: str,
    dedupe_key: str | None = None,
    background_tasks: BackgroundTasks | None = None,
) -> None:
    recipients = db.query(User).filter(User.id.in_(set(recipient_ids)), User.is_active.is_(True)).all()
    created_ids = []
    for user in recipients:
        key = f"{dedupe_key}:{user.id}" if dedupe_key else None
        if key and db.query(Notification.id).filter(Notification.dedupe_key == key).first():
            continue
        results = {"in_app": "stored"}
        notification = Notification(
            user_id=user.id,
            category=category,
            title=title,
            message=message,
            link_url=link_url,
            delivery_results=results,
            dedupe_key=key,
            created_at=datetime.now(timezone.utc),
        )
        db.add(notification)
        db.flush()
        notification.delivery_results = dict(results)
        created_ids.append(notification.id)
    db.commit()
    if background_tasks and created_ids:
        background_tasks.add_task(deliver_notification_channels, created_ids)
    elif created_ids:
        deliver_notification_channels(created_ids)


def deliver_notification_channels(
    notification_ids: list[int],
    session_factory: Callable[[], Session] = SessionLocal,
) -> None:
    db = session_factory()
    try:
        notifications = db.query(Notification).filter(Notification.id.in_(notification_ids)).all()
        for notification in notifications:
            user = db.get(User, notification.user_id)
            preference = db.get(NotificationPreference, notification.user_id)
            if not user or not preference:
                continue
            results = dict(notification.delivery_results or {})
            if preference.email_enabled:
                try:
                    results["email"] = _send_email(user, notification.title, notification.message)
                except Exception as exc:
                    logger.exception("Email notification delivery failed for user %s", user.id)
                    results["email"] = f"failed: {exc}"
            if preference.sms_enabled:
                try:
                    results["sms"] = _send_sms(user, notification.title, notification.message)
                except Exception as exc:
                    logger.exception("SMS notification delivery failed for user %s", user.id)
                    results["sms"] = f"failed: {exc}"
            if preference.push_enabled:
                subscriptions = db.query(PushSubscription).filter(PushSubscription.user_id == user.id).all()
                push_results = []
                for subscription in subscriptions:
                    try:
                        push_results.append(_send_push(subscription, notification.title, notification.message))
                    except Exception as exc:
                        logger.exception("Push notification delivery failed for user %s", user.id)
                        push_results.append(f"failed: {exc}")
                        if getattr(getattr(exc, "response", None), "status_code", None) == 410:
                            db.delete(subscription)
                results["push"] = "no_subscription" if not subscriptions else (
                    "sent" if all(result == "sent" for result in push_results) else "; ".join(push_results)
                )
            notification.delivery_results = results
        db.commit()
    finally:
        db.close()
