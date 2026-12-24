"""Celery application and periodic maintenance-alert schedule."""

import os

from celery import Celery

redis_url = os.getenv("CELERY_BROKER_URL", "redis://127.0.0.1:6379/0")
celery_app = Celery("fleetflow", broker=redis_url, backend=redis_url, include=["app.tasks"])
celery_app.conf.update(
    timezone="Asia/Kolkata",
    beat_schedule={
        "refresh-maintenance-alerts-every-15-minutes": {
            "task": "app.tasks.refresh_maintenance_alerts",
            "schedule": 900.0,
        },
        "refresh-delivery-notifications-every-5-minutes": {
            "task": "app.tasks.refresh_delivery_notifications",
            "schedule": 300.0,
        },
    },
)
