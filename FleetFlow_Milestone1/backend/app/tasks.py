from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import joinedload

from app.celery_app import celery_app
from app.database import SessionLocal
from app.models import MaintenanceSchedule, MaintenanceStatus, Shipment, ShipmentStatus, Vehicle
from app.notification_delivery import create_notifications, operations_recipient_ids


@celery_app.task(name="app.tasks.generate_maintenance_alert_digest")
def generate_maintenance_alert_digest() -> dict:
    db = SessionLocal()
    try:
        now = datetime.now(timezone.utc)
        schedules = (
            db.query(MaintenanceSchedule)
            .options(joinedload(MaintenanceSchedule.vehicle))
            .filter(MaintenanceSchedule.status == MaintenanceStatus.scheduled)
            .all()
        )
        overdue = []
        upcoming = []
        recipients = operations_recipient_ids(db)
        for schedule in schedules:
            scheduled_at = schedule.scheduled_at.replace(tzinfo=timezone.utc) if schedule.scheduled_at.tzinfo is None else schedule.scheduled_at
            if scheduled_at < now:
                overdue.append({
                    "schedule_id": schedule.id,
                    "vehicle_code": schedule.vehicle.vehicle_id,
                    "service_type": schedule.service_type,
                })
                category = "maintenance_overdue"
            elif scheduled_at <= now + timedelta(days=7):
                upcoming.append({
                    "schedule_id": schedule.id,
                    "vehicle_code": schedule.vehicle.vehicle_id,
                    "service_type": schedule.service_type,
                })
                category = "maintenance_upcoming"
            else:
                continue
            driver_id = db.query(Vehicle.assigned_driver_id).filter(Vehicle.id == schedule.vehicle_id).scalar()
            schedule_recipients = set(recipients)
            if driver_id:
                schedule_recipients.add(driver_id)
            create_notifications(
                db,
                schedule_recipients,
                "maintenance_alert",
                "Maintenance overdue" if category == "maintenance_overdue" else "Upcoming maintenance",
                f"{schedule.service_type} for vehicle {schedule.vehicle.vehicle_id} is "
                f"{'overdue' if category == 'maintenance_overdue' else 'scheduled within 7 days'}.",
                "/maintenance",
                dedupe_key=f"{category}-{schedule.id}-{scheduled_at.isoformat()}",
            )
        result = {
            "generated_at": now.isoformat(),
            "overdue_count": len(overdue),
            "upcoming_count": len(upcoming),
            "overdue": overdue,
            "upcoming": upcoming,
        }
        print(f"[FleetFlow maintenance alert digest] {result}", flush=True)
        return result
    finally:
        db.close()


@celery_app.task(name="app.tasks.generate_shipment_risk_summary")
def generate_shipment_risk_summary() -> dict:
    db = SessionLocal()
    try:
        now = datetime.now(timezone.utc)
        shipments = db.query(Shipment).all()
        active_statuses = {
            ShipmentStatus.assigned,
            ShipmentStatus.in_transit,
            ShipmentStatus.delayed,
        }
        active = [shipment for shipment in shipments if shipment.status in active_statuses]
        delayed = [
            shipment for shipment in active
            if shipment.status == ShipmentStatus.delayed
            or (shipment.estimated_arrival is not None and (
                shipment.estimated_arrival.replace(tzinfo=timezone.utc)
                if shipment.estimated_arrival.tzinfo is None
                else shipment.estimated_arrival
            ) < now)
        ]
        result = {
            "generated_at": now.isoformat(),
            "active_deliveries": len(active),
            "delayed_deliveries": len(delayed),
            "total_shipments": len(shipments),
        }
        print(f"[FleetFlow shipment risk summary] {result}", flush=True)
        return result
    finally:
        db.close()
