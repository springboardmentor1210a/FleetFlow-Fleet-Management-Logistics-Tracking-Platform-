"""Recurring reminders and optional outbound notification adapters."""
import os
import smtplib
import secrets

if not os.getenv("JWT_SECRET_KEY"):
    os.environ["JWT_SECRET_KEY"] = secrets.token_urlsafe(48)
from datetime import date, timedelta
from email.message import EmailMessage
from urllib.parse import urlsplit, unquote

import httpx
from celery import Celery
from sqlalchemy import select

from app.core.database import SessionLocal
from app.models import Vehicle
from app.models.operations import Event, Maintenance, NotificationReceipt

app = Celery("fleetflow", broker=os.getenv("REDIS_URL", "redis://localhost:6379/0"))
app.conf.beat_schedule = {
    "service-reminders": {"task": "app.jobs.reminders", "schedule": 60.0},
    "outbound-notifications": {"task": "app.jobs.notifications", "schedule": 30.0},
}


@app.task
def reminders():
    today = date.today()
    with SessionLocal.begin() as db:
        rows = db.execute(select(Maintenance, Vehicle).join(Vehicle).where(
            Maintenance.completed_on.is_(None), Maintenance.due_on <= today + timedelta(days=7)))
        for service, vehicle in rows:
            stage = "overdue" if service.due_on < today else "due soon"
            key = f"service:{service.id}:{stage}"
            if db.scalar(select(Event.id).where(Event.dedupe_key == key)) is None:
                db.add(Event(kind="Maintenance reminder", subject=vehicle.vehicle_id, driver_id=vehicle.assigned_driver_id,
                             message=f"{service.category} is {stage} ({service.due_on})", dedupe_key=key))


def send(channel, destination, event):
    if channel == "email":
        config = urlsplit(destination)
        message = EmailMessage()
        message["From"] = os.environ["SMTP_FROM"]
        message["To"] = os.environ["NOTIFICATION_EMAIL"]
        message["Subject"] = f"FleetFlow / {event.kind}"
        message.set_content(event.message)
        client = smtplib.SMTP_SSL if config.scheme == "smtps" else smtplib.SMTP
        with client(config.hostname, config.port or (465 if config.scheme == "smtps" else 587), timeout=8) as smtp:
            if config.scheme != "smtps":
                smtp.starttls()
            if config.username:
                smtp.login(unquote(config.username), unquote(config.password or ""))
            smtp.send_message(message)
    else:
        httpx.post(destination, timeout=8, headers={"Idempotency-Key": f"fleetflow-{event.id}-{channel}"},
                   json={"id": event.id, "kind": event.kind, "subject": event.subject, "message": event.message}).raise_for_status()


@app.task
def notifications():
    for channel, env in (("email", "SMTP_URL"), ("sms", "SMS_WEBHOOK_URL"), ("push", "PUSH_WEBHOOK_URL")):
        target = os.getenv(env)
        if not target:
            continue
        with SessionLocal() as db:
            events = db.scalars(select(Event).where(~select(NotificationReceipt.event_id).where(
                NotificationReceipt.event_id == Event.id, NotificationReceipt.channel == channel).exists()).order_by(Event.id).limit(25)).all()
            for event in events:
                try:
                    send(channel, target, event)
                except (OSError, smtplib.SMTPException, httpx.HTTPError, ValueError, KeyError):
                    # Leave failed events pending for the next worker cycle.
                    continue
                db.add(NotificationReceipt(event_id=event.id, channel=channel))
                db.commit()
