"""Automatic Delayed Shipment Monitoring Celery Tasks."""

from datetime import datetime, timedelta, timezone

from app.core.logging_config import celery_logger
from app.tasks.base import FleetFlowBaseTask
from app.tasks.celery_app import celery_app, is_broker_reachable


def _ensure_aware(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def execute_delayed_shipment_monitoring(db, dispatch_async_email: bool = True) -> dict:
    """Inspect active shipments for ETA breaches or stalled transit and trigger alerts."""
    from app.models import Notification, Shipment, ShipmentEvent, User, Vehicle
    from app.services.notification_service import create_notification

    now = datetime.now(timezone.utc)
    six_hours_ago = now - timedelta(hours=6)

    active_shipments = (
        db.query(Shipment)
        .filter(Shipment.status.in_(["Assigned", "In Transit", "Delayed"]))
        .all()
    )

    ops_emails = [
        u.email
        for u in db.query(User)
        .filter(User.role.in_(["Dispatcher", "Fleet Manager", "Administrator"]), User.is_active == True)  # noqa: E712
        .all()
        if u.email
    ]

    newly_flagged = 0
    alerts_generated = 0
    emails_queued = 0

    for shipment in active_shipments:
        vehicle = db.query(Vehicle).filter(Vehicle.id == shipment.vehicle_id).first() if shipment.vehicle_id else None
        eta_breached = bool(shipment.eta and _ensure_aware(shipment.eta) < now and shipment.progress_pct < 100.0)
        stalled_in_transit = False
        if (
            shipment.status == "In Transit"
            and vehicle
            and vehicle.last_telemetry_at
            and (now - _ensure_aware(vehicle.last_telemetry_at)) > timedelta(hours=2)
            and (vehicle.current_speed_kmph or 0.0) < 5.0
        ):
            stalled_in_transit = True

        is_delayed_condition = shipment.status == "Delayed" or eta_breached or stalled_in_transit
        if not is_delayed_condition:
            continue

        if shipment.status != "Delayed":
            reason = (
                "Automated ETA SLA breach detected by background monitor"
                if eta_breached
                else "Automated stall detection (low speed & stale telemetry >2h)"
            )
            shipment.status = "Delayed"
            shipment.delay_reason = shipment.delay_reason or reason
            if shipment.eta and _ensure_aware(shipment.eta) < now:
                shipment.eta = now + timedelta(minutes=60)

            db.add(
                ShipmentEvent(
                    shipment_id=shipment.id,
                    status="Delayed",
                    location_city=vehicle.current_city if vehicle else shipment.pickup_city,
                    location_state=vehicle.current_state if vehicle else shipment.pickup_state,
                    lat=vehicle.current_lat if vehicle else shipment.pickup_lat,
                    lng=vehicle.current_lng if vehicle else shipment.pickup_lng,
                    notes=shipment.delay_reason,
                )
            )
            newly_flagged += 1

        existing_recent = (
            db.query(Notification)
            .filter(
                Notification.related_entity_type == "shipment_delay",
                Notification.related_entity_id == shipment.id,
                Notification.created_at >= six_hours_ago,
            )
            .first()
        )
        if existing_recent:
            continue

        title = f"Delay Alert: {shipment.tracking_number} ({shipment.pickup_city} -> {shipment.delivery_city})"
        message = (
            f"Shipment {shipment.tracking_number} for {shipment.customer_name} is Delayed "
            f"({shipment.progress_pct:.0f}% complete). Reason: {shipment.delay_reason or 'Corridor congestion'}."
        )

        create_notification(
            db,
            category="Shipment Delay",
            title=title,
            message=message,
            severity="critical",
            channel="Push",
            target_role="Dispatcher",
            related_entity_type="shipment_delay",
            related_entity_id=shipment.id,
        )
        alerts_generated += 1

        if dispatch_async_email and ops_emails and is_broker_reachable(0.5):
            from app.tasks.notification_tasks import send_email_notification_task

            for email_addr in ops_emails[:2]:
                send_email_notification_task.delay(
                    recipient_email=email_addr,
                    subject=title,
                    body=message,
                    category="Shipment Delay",
                    severity="critical",
                    target_role="Dispatcher",
                )
                emails_queued += 1

    db.commit()
    return {
        "scanned_shipments": len(active_shipments),
        "newly_flagged_delayed": newly_flagged,
        "alerts_generated": alerts_generated,
        "emails_queued": emails_queued,
        "checked_at": now.isoformat(),
    }


@celery_app.task(
    name="fleetflow.monitor_delayed_shipments",
    base=FleetFlowBaseTask,
    bind=True,
)
def monitor_delayed_shipments_task(self) -> dict:
    """Periodic Celery Beat task monitoring active India shipments for delays."""
    with self.db_session() as db:
        result = execute_delayed_shipment_monitoring(db, dispatch_async_email=True)
        celery_logger.info("Delayed shipment monitor completed: %s", result)
        return result
