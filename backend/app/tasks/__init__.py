"""FleetFlow Celery Background Tasks Package."""

from app.tasks.celery_app import celery_app, get_celery_health, is_broker_reachable
from app.tasks.maintenance_tasks import scan_maintenance_reminders_task
from app.tasks.shipment_tasks import monitor_delayed_shipments_task
from app.tasks.analytics_tasks import process_fuel_analytics_task
from app.tasks.health_tasks import run_vehicle_health_checks_task, step_simulated_telemetry_task
from app.tasks.notification_tasks import send_email_notification_task, verify_retry_recovery_task

__all__ = [
    "celery_app",
    "get_celery_health",
    "is_broker_reachable",
    "scan_maintenance_reminders_task",
    "monitor_delayed_shipments_task",
    "process_fuel_analytics_task",
    "run_vehicle_health_checks_task",
    "step_simulated_telemetry_task",
    "send_email_notification_task",
    "verify_retry_recovery_task",
]
