
from datetime import datetime, timedelta
from uuid import uuid4

from celery_app import celery_app
from database import SessionLocal
from models import Shipment, Notification, BackgroundTaskExecution


@celery_app.task(
    bind=True,
    name="tasks.shipment_tasks.check_shipment_alerts",
    max_retries=3,
    default_retry_delay=60,
    autoretry_for=(Exception,),
    retry_kwargs={"max_retries": 3}
)
def check_shipment_alerts(self):
    db = SessionLocal()
    task_id = self.request.id or str(uuid4())

    try:
        execution = (
            db.query(BackgroundTaskExecution)
            .filter(BackgroundTaskExecution.task_id == task_id)
            .first()
        )

        if not execution:
            execution = BackgroundTaskExecution(
                task_id=task_id,
                task_name="tasks.shipment_tasks.check_shipment_alerts",
                status="RUNNING"
            )
            db.add(execution)

        execution.status = "RUNNING"
        execution.started_at = datetime.now()
        execution.completed_at = None
        execution.result = None
        db.commit()

        now = datetime.now()
        upcoming = now + timedelta(hours=24)

        shipments = (
            db.query(Shipment)
            .filter(
                Shipment.estimated_delivery.isnot(None),
                ~Shipment.status.in_(["Delivered", "Cancelled"])
            )
            .all()
        )

        grouped_alerts = {}

        for shipment in shipments:
            if shipment.estimated_delivery < now:
                alert_type = "Shipment Overdue"

            elif shipment.estimated_delivery <= upcoming:
                alert_type = "Shipment Due Soon"

            else:
                continue

            group_key = (shipment.trip_id, alert_type)

            if group_key not in grouped_alerts:
                grouped_alerts[group_key] = []

            grouped_alerts[group_key].append(shipment)

        notifications_created = 0
        alert_results = []

        for (trip_id, alert_type), group in grouped_alerts.items():

                        # Check existing notifications against individual shipments.
            new_shipments = []

            for shipment in group:
                existing_query = db.query(Notification).filter(
                    Notification.alert_type == alert_type,
                    Notification.message.contains(
                        shipment.tracking_number
                    )
                )

                if trip_id is None:
                    existing_query = existing_query.filter(
                        Notification.trip_id.is_(None)
                    )
                else:
                    existing_query = existing_query.filter(
                        Notification.trip_id == trip_id
                    )

                if not existing_query.first():
                    new_shipments.append(shipment)

            if not new_shipments:
                continue

            tracking_numbers = [
                shipment.tracking_number
                for shipment in new_shipments
            ]

            notification = Notification(
                trip_id=trip_id,
                vehicle_id=(
                    new_shipments[0].vehicle_id
                    if all(
                        item.vehicle_id == new_shipments[0].vehicle_id
                        for item in new_shipments
                    )
                    else None
                ),
                alert_type=alert_type,
                title=alert_type,
                message=(
                    f"{len(new_shipments)} shipment(s) require attention. "
                    f"Tracking numbers: "
                    f"{', '.join(tracking_numbers)[:160]}"
                )
            )

            db.add(notification)
            notifications_created += 1

            alert_results.append({
                "trip_id": trip_id,
                "alert_type": alert_type,
                "shipment_count": len(new_shipments),
                "tracking_numbers": tracking_numbers
            })

        result = {
            "checked_at": now.isoformat(),
            "shipments_checked": len(shipments),
            "alert_groups": len(grouped_alerts),
            "notifications_created": notifications_created,
            "alerts": alert_results
        }

        execution.status = "SUCCESS"
        execution.completed_at = datetime.now()
        execution.result = str(result)

        db.commit()

        print(
            "Shipment alert task completed: "
            f"{len(grouped_alerts)} alert groups, "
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
