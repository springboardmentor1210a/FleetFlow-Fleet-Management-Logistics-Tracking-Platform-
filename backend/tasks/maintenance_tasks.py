
import json
from datetime import datetime, timedelta
from uuid import uuid4

from celery_app import celery_app
from database import SessionLocal
from models import (
    Maintenance,
    Notification,
    BackgroundTaskExecution,
    VehicleInspection
)


@celery_app.task(
    bind=True,
    name="tasks.maintenance_tasks.check_maintenance_alerts",
    max_retries=3,
    default_retry_delay=60,
    autoretry_for=(Exception,),
    retry_kwargs={"max_retries": 3}
)
def check_maintenance_alerts(self):
    db = SessionLocal()
    task_id = self.request.id or str(uuid4())

    try:
        execution = (
            db.query(BackgroundTaskExecution)
            .filter(
                BackgroundTaskExecution.task_id == task_id
            )
            .first()
        )

        if not execution:
            execution = BackgroundTaskExecution(
                task_id=task_id,
                task_name="tasks.maintenance_tasks.check_maintenance_alerts",
                status="RUNNING"
            )
            db.add(execution)

        execution.status = "RUNNING"
        execution.started_at = datetime.now()
        execution.completed_at = None
        execution.result = None
        db.commit()

        today = datetime.now().date()
        upcoming_date = today + timedelta(days=7)

        records = (
            db.query(Maintenance)
            .filter(
                Maintenance.status == "Scheduled",
                Maintenance.scheduled_date.isnot(None)
            )
            .all()
        )

        alerts = []
        notifications_created = 0

        for record in records:
            scheduled_date = record.scheduled_date

            if isinstance(scheduled_date, datetime):
                scheduled_date = scheduled_date.date()

            if scheduled_date < today:
                alert_type = "Overdue"

            elif scheduled_date <= upcoming_date:
                alert_type = "Due Soon"

            else:
                continue

            alerts.append({
                "maintenance_id": record.id,
                "vehicle_id": record.vehicle_id,
                "service_type": record.service_type,
                "scheduled_date": scheduled_date.isoformat(),
                "alert": alert_type
            })

            # Avoid duplicate notifications for the same
            # maintenance record and alert type.
            existing = (
                db.query(Notification)
                .filter(
                    Notification.maintenance_id == record.id,
                    Notification.alert_type == alert_type
                )
                .first()
            )

            if existing:
                continue

            registration = (
                record.vehicle.registration_number
                if record.vehicle else "Unknown vehicle"
            )

            notification = Notification(
                maintenance_id=record.id,
                vehicle_id=record.vehicle_id,
                alert_type=alert_type,
                title=f"Maintenance {alert_type}",
                message=(
                    f"{record.service_type} for vehicle "
                    f"{registration} is {alert_type.lower()}."
                )
            )

            db.add(notification)
            notifications_created += 1

        result = {
            "checked_at": datetime.now().isoformat(),
            "total_records_checked": len(records),
            "total_alerts": len(alerts),
            "notifications_created": notifications_created,
            "alerts": alerts
        }

        execution.status = "SUCCESS"
        execution.completed_at = datetime.now()
        execution.result = json.dumps(result)

        db.commit()

        print(
            "Maintenance background task completed: "
            f"{len(alerts)} alerts, "
            f"{notifications_created} notifications created."
        )

        return result

    except Exception as exc:
        db.rollback()

        try:
            execution = (
                db.query(BackgroundTaskExecution)
                .filter(
                    BackgroundTaskExecution.task_id == task_id
                )
                .first()
            )

            if execution:
                execution.status = "FAILURE"
                execution.completed_at = datetime.now()
                execution.result = str(exc)[:4000]
                db.commit()

        except Exception:
            db.rollback()

        raise

    finally:
        db.close()



@celery_app.task(
    bind=True,
    name="tasks.maintenance_tasks.check_vehicle_inspection_alerts",
    max_retries=3,
    default_retry_delay=60,
    autoretry_for=(Exception,),
    retry_kwargs={"max_retries": 3}
)
def check_vehicle_inspection_alerts(self):
    db = SessionLocal()
    task_id = self.request.id or str(uuid4())

    try:
        execution = (
            db.query(BackgroundTaskExecution)
            .filter(
                BackgroundTaskExecution.task_id == task_id
            )
            .first()
        )

        if not execution:
            execution = BackgroundTaskExecution(
                task_id=task_id,
                task_name="tasks.maintenance_tasks.check_vehicle_inspection_alerts",
                status="RUNNING"
            )
            db.add(execution)

        execution.status = "RUNNING"
        execution.started_at = datetime.now()
        execution.completed_at = None
        execution.result = None
        db.commit()

        today = datetime.now().date()
        upcoming_date = today + timedelta(days=7)

        records = (
            db.query(VehicleInspection)
            .filter(
                VehicleInspection.result != "Completed",
                VehicleInspection.next_due_date.isnot(None)
            )
            .all()
        )

        alerts = []
        notifications_created = 0

        for record in records:
            due_date = record.next_due_date

            if isinstance(due_date, datetime):
                due_date = due_date.date()

            if due_date < today:
                alert_type = "Inspection Overdue"

            elif due_date <= upcoming_date:
                alert_type = "Inspection Due Soon"

            else:
                continue

            alerts.append({
                "inspection_id": record.id,
                "vehicle_id": record.vehicle_id,
                "inspection_type": record.inspection_type,
                "due_date": due_date.isoformat(),
                "alert_type": alert_type
            })
            inspection_marker = f"[Inspection ID: {record.id}]"
            existing = (
                db.query(Notification)
                .filter(
                    Notification.vehicle_id == record.vehicle_id,
                    Notification.alert_type == alert_type,
                    Notification.message.contains(inspection_marker)
                )
                .first()
            )

            if existing:
                continue

            registration = (
                record.vehicle.registration_number
                if record.vehicle else "Unknown vehicle"
            )

            notification = Notification(
                vehicle_id=record.vehicle_id,
                alert_type=alert_type,
                title=alert_type,
                message=(
                    f"{record.inspection_type} for vehicle "
                    f"{registration} is {alert_type.lower()}. "
                    f"{inspection_marker}"
                )
            )
            db.add(notification)
            notifications_created += 1

        result = {
            "checked_at": datetime.now().isoformat(),
            "total_alerts": len(alerts),
            "notifications_created": notifications_created,
            "alerts": alerts
        }

        execution.status = "SUCCESS"
        execution.completed_at = datetime.now()
        execution.result = json.dumps(result)

        db.commit()

        print(
            "Vehicle inspection check completed: "
            f"{len(alerts)} alerts, "
            f"{notifications_created} notifications created."
        )

        return result

    except Exception as exc:
        db.rollback()

        try:
            execution = (
                db.query(BackgroundTaskExecution)
                .filter(
                    BackgroundTaskExecution.task_id == task_id
                )
                .first()
            )

            if execution:
                execution.status = "FAILURE"
                execution.completed_at = datetime.now()
                execution.result = str(exc)[:4000]
                db.commit()

        except Exception:
            db.rollback()

        raise

    finally:
        db.close()

