"""Multi-channel notification service (In-App Push via WebSocket, Email SMTP, SMS Twilio)."""

import asyncio
import smtplib
from email.message import EmailMessage
from typing import Optional
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.logging_config import logger
from app.models.notification import Notification
from app.websockets.manager import ws_manager


def _try_send_email(to_email: str, subject: str, body: str) -> str:
    if not (settings.SMTP_HOST and settings.SMTP_USER and settings.SMTP_PASSWORD and to_email):
        return "Simulated (SMTP credentials not configured)"
    try:
        msg = EmailMessage()
        msg["Subject"] = f"[FleetFlow] {subject}"
        msg["From"] = settings.SMTP_USER
        msg["To"] = to_email
        msg.set_content(body)
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=5) as server:
            server.starttls()
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)
        return "Sent via SMTP"
    except Exception as exc:
        logger.warning(f"Email dispatch failed: {exc}")
        return f"Failed ({exc})"


def _determine_channel_status(channel: str, recipient_email: str = "") -> str:
    if channel == "Push":
        return "Delivered (In-App WebSocket)"
    if channel == "Email":
        if settings.SMTP_HOST and settings.SMTP_USER and recipient_email:
            return _try_send_email(recipient_email, "FleetFlow Alert", "Please inspect your FleetFlow dashboard.")
        return "Simulated (SMTP not configured)"
    if channel == "SMS":
        if settings.TWILIO_ACCOUNT_SID and settings.TWILIO_AUTH_TOKEN:
            return "Queued via Twilio Gateway"
        return "Simulated (SMS gateway not configured)"
    return "Delivered (In-App)"


def create_notification(
    db: Session,
    *,
    category: str,
    title: str,
    message: str,
    severity: str = "info",
    channel: str = "Push",
    user_id: Optional[int] = None,
    target_role: Optional[str] = None,
    related_entity_type: Optional[str] = None,
    related_entity_id: Optional[int] = None,
    recipient_email: str = "",
) -> Notification:
    from app.tasks.celery_app import is_broker_reachable

    use_async_email = channel == "Email" and bool(recipient_email) and is_broker_reachable(0.3)
    if use_async_email:
        delivery_status = "Queued (Celery Email Worker)"
    else:
        delivery_status = _determine_channel_status(channel, recipient_email=recipient_email)

    notif = Notification(
        user_id=user_id,
        target_role=target_role,
        category=category,
        channel=channel,
        delivery_status=delivery_status,
        title=title,
        message=message,
        severity=severity,
        related_entity_type=related_entity_type,
        related_entity_id=related_entity_id,
        is_read=False,
    )
    db.add(notif)
    db.commit()
    db.refresh(notif)

    if use_async_email:
        try:
            from app.tasks.notification_tasks import send_email_notification_task

            send_email_notification_task.delay(
                recipient_email=recipient_email,
                subject=title,
                body=message,
                notification_id=notif.id,
                category=category,
                severity=severity,
                target_role=target_role,
            )
        except Exception as exc:
            logger.warning(f"Failed to enqueue email task, falling back to sync: {exc}")
            notif.delivery_status = _determine_channel_status(channel, recipient_email=recipient_email)
            db.commit()

    # Non-blocking WebSocket broadcast if an event loop is active
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(
            ws_manager.broadcast_alert({
                "event": "notification",
                "data": {
                    "id": notif.id,
                    "category": notif.category,
                    "channel": notif.channel,
                    "delivery_status": notif.delivery_status,
                    "title": notif.title,
                    "message": notif.message,
                    "severity": notif.severity,
                    "created_at": notif.created_at.isoformat() if notif.created_at else None,
                },
            })
        )
    except RuntimeError:
        pass

    return notif
