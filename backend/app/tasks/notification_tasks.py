"""Background Email Notification & Retry Verification Celery Tasks."""

import smtplib
from datetime import datetime, timezone
from email.message import EmailMessage
from typing import Optional

from app.core.config import settings
from app.core.logging_config import celery_logger
from app.tasks.base import FleetFlowBaseTask
from app.tasks.celery_app import celery_app


def _dispatch_smtp_email(recipient_email: str, subject: str, body: str) -> str:
    """Send an email via configured SMTP server or return explicit unconfigured status."""
    if not recipient_email:
        return "Skipped (No recipient email)"
    if not (settings.SMTP_HOST and settings.SMTP_USER and settings.SMTP_PASSWORD):
        return "Simulated (SMTP not configured - Celery Processed)"

    msg = EmailMessage()
    msg["Subject"] = f"[FleetFlow] {subject}"
    msg["From"] = settings.SMTP_USER
    msg["To"] = recipient_email
    msg.set_content(body)

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
        server.starttls()
        server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        server.send_message(msg)
    return "Sent via SMTP (Celery)"


@celery_app.task(
    name="fleetflow.send_email_notification",
    base=FleetFlowBaseTask,
    bind=True,
    autoretry_for=(smtplib.SMTPException, ConnectionError, TimeoutError, OSError),
    retry_kwargs={"max_retries": 3},
    retry_backoff=True,
)
def send_email_notification_task(
    self,
    recipient_email: str,
    subject: str,
    body: str,
    notification_id: Optional[int] = None,
    category: str = "System Alert",
    severity: str = "info",
    target_role: Optional[str] = None,
) -> dict:
    """Deliver email notifications asynchronously and persist delivery status in PostgreSQL."""
    from app.models import Notification

    celery_logger.info(
        "Processing email task [id=%s] to=%s subject=%s",
        self.request.id,
        recipient_email,
        subject,
    )

    delivery_status = _dispatch_smtp_email(recipient_email, subject, body)

    with self.db_session() as db:
        if notification_id is not None:
            notif = db.query(Notification).filter(Notification.id == notification_id).first()
            if notif:
                notif.delivery_status = delivery_status
                db.commit()
        else:
            notif = Notification(
                target_role=target_role,
                category=category,
                channel="Email",
                delivery_status=delivery_status,
                title=subject[:160],
                message=body,
                severity=severity,
                is_read=False,
            )
            db.add(notif)
            db.commit()
            db.refresh(notif)
            notification_id = notif.id

    return {
        "status": "completed",
        "task_id": self.request.id,
        "notification_id": notification_id,
        "recipient_email": recipient_email,
        "delivery_status": delivery_status,
        "processed_at": datetime.now(timezone.utc).isoformat(),
    }


@celery_app.task(
    name="fleetflow.test_retry_recovery",
    base=FleetFlowBaseTask,
    bind=True,
    max_retries=2,
)
def verify_retry_recovery_task(self, fail_first_attempt: bool = True) -> dict:
    """Diagnostic task verifying Celery retry mechanism & error logging."""
    if fail_first_attempt and self.request.retries == 0:
        celery_logger.warning(
            "Simulating transient failure in verify_retry_recovery_task [id=%s] to verify retry",
            self.request.id,
        )
        raise self.retry(exc=RuntimeError("Transient test error for retry verification"), countdown=1)

    return {
        "status": "recovered",
        "task_id": self.request.id,
        "retries_attempted": self.request.retries,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
