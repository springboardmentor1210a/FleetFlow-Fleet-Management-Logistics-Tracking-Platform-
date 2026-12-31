
import os
from celery import Celery
from dotenv import load_dotenv

load_dotenv()

REDIS_URL = os.getenv(
    "REDIS_URL",
    "redis://localhost:6379/0"
)

celery_app = Celery(
    "fleetflow",
    broker=REDIS_URL,
    backend=REDIS_URL,
    include=[
        "tasks.maintenance_tasks",
        "tasks.shipment_tasks"
    ]
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",

    timezone="Asia/Kolkata",
    enable_utc=True,

    task_track_started=True,
    task_acks_late=True,
    worker_prefetch_multiplier=1,
    task_reject_on_worker_lost=True,

    result_expires=86400,

    beat_schedule={
        "check-maintenance-alerts-every-day": {
            "task": "tasks.maintenance_tasks.check_maintenance_alerts",
            "schedule": 86400.0,
        },
        
"check-vehicle-inspections-every-day": {
    "task": "tasks.maintenance_tasks.check_vehicle_inspection_alerts",
    "schedule": 86400.0,
},

        "check-shipment-alerts-every-hour": {
            "task": "tasks.shipment_tasks.check_shipment_alerts",
            "schedule": 3600.0,
        }
    }
)
