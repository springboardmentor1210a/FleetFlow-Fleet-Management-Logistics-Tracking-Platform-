from celery import Celery
from celery.schedules import crontab

celery_app = Celery(
    "fleetflow",
    broker="redis://localhost:6379/0",
    backend="redis://localhost:6379/1",
    include=[
        "app.tasks.maintenance_tasks",
        "app.tasks.licence_expiry_tasks"
    ]
)

celery_app.conf.update(
    timezone="Asia/Kolkata",
    enable_utc=True,
    task_track_started=True,
    result_expires=3600,
    broker_connection_retry_on_startup=True,

    beat_schedule={
        "upcoming-maintenance-reminders": {
            "task": "maintenance.send_upcoming_reminders",
            "schedule": crontab(hour=8, minute=0),
        },

        "overdue-maintenance-alerts": {
            "task": "maintenance.send_overdue_alerts",
            "schedule": crontab(hour=8, minute=5),
        },

        "daily-driver-licence-expiry-check": {
            "task": "drivers.check_licence_expiry",
            "schedule": crontab(hour=8, minute=10),
        },
    }
)