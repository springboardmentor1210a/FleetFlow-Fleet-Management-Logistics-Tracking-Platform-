from celery import Celery

from app.config import settings

celery_app = Celery(
    "fleetflow",
    broker=settings.celery_broker_url,
    backend=settings.celery_result_backend,
    include=["app.tasks"],
)

celery_app.conf.update(
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    task_acks_late=True,
    task_reject_on_worker_lost=True,
    worker_prefetch_multiplier=1,
    broker_connection_retry_on_startup=True,
    broker_connection_max_retries=1,
    broker_transport_options={"socket_connect_timeout": 3, "socket_timeout": 3},
    redis_backend_transport_options={"socket_connect_timeout": 3, "socket_timeout": 3},
    result_expires=3600,
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    beat_schedule={
        "maintenance-alert-digest-hourly": {
            "task": "app.tasks.generate_maintenance_alert_digest",
            "schedule": 3600.0,
        },
        "shipment-status-scan-hourly": {
            "task": "app.tasks.generate_shipment_risk_summary",
            "schedule": 3600.0,
        },
    },
)
