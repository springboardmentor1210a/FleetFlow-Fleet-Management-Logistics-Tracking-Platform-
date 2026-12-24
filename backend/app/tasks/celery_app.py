"""Celery application configuration, Redis broker setup, Beat schedule, and signal logging."""

from celery import Celery
from celery.schedules import crontab
from celery.signals import task_failure, task_prerun, task_retry, task_success

from app.core.config import settings
from app.core.logging_config import celery_logger

BROKER_URL = settings.CELERY_BROKER_URL or settings.REDIS_URL or "redis://localhost:6379/1"
RESULT_BACKEND = settings.CELERY_RESULT_BACKEND or settings.REDIS_URL or "redis://localhost:6379/2"

celery_app = Celery(
    "fleetflow_tasks",
    broker=BROKER_URL,
    backend=RESULT_BACKEND,
    include=[
        "app.tasks.maintenance_tasks",
        "app.tasks.shipment_tasks",
        "app.tasks.analytics_tasks",
        "app.tasks.health_tasks",
        "app.tasks.notification_tasks",
    ],
)

celery_app.conf.update(
    timezone=settings.CELERY_TIMEZONE,
    enable_utc=True,
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    task_track_started=True,
    task_acks_late=True,
    worker_prefetch_multiplier=1,
    broker_connection_retry_on_startup=True,
    broker_connection_max_retries=5,
    result_expires=3600,
    task_always_eager=settings.CELERY_TASK_ALWAYS_EAGER,
    task_eager_propagates=settings.CELERY_TASK_ALWAYS_EAGER,
    beat_schedule={
        "automatic-maintenance-reminders-30m": {
            "task": "fleetflow.scan_maintenance_reminders",
            "schedule": crontab(minute="*/30"),
        },
        "automatic-delayed-shipment-monitoring-5m": {
            "task": "fleetflow.monitor_delayed_shipments",
            "schedule": crontab(minute="*/5"),
        },
        "background-fuel-analytics-15m": {
            "task": "fleetflow.process_fuel_analytics",
            "schedule": crontab(minute="*/15"),
        },
        "periodic-vehicle-health-checks-1h": {
            "task": "fleetflow.run_vehicle_health_checks",
            "schedule": crontab(minute=0),
        },
        "step-simulated-telemetry-30s": {
            "task": "fleetflow.step_simulated_telemetry",
            "schedule": 30.0,
        },
    },
)


def is_broker_reachable(timeout_seconds: float = 1.0) -> bool:
    """Check whether the configured Redis Celery broker is reachable."""
    try:
        import redis as redis_lib

        client = redis_lib.from_url(BROKER_URL, socket_connect_timeout=timeout_seconds)
        return bool(client.ping())
    except Exception:
        return False


def get_celery_health() -> dict:
    """Inspect Redis broker connectivity and active Celery worker processes."""
    broker_ok = is_broker_reachable()
    workers = []
    if broker_ok:
        try:
            inspect = celery_app.control.inspect(timeout=1.0)
            ping_res = inspect.ping() or {}
            workers = list(ping_res.keys())
        except Exception as exc:
            celery_logger.debug("Worker inspection skipped or failed: %s", exc)

    return {
        "broker_url": BROKER_URL.split("@")[-1],
        "broker_status": "connected" if broker_ok else "unreachable",
        "active_workers": workers,
        "worker_count": len(workers),
        "scheduled_jobs": list(celery_app.conf.beat_schedule.keys()),
    }


@task_prerun.connect
def _log_task_start(sender=None, task_id=None, args=None, kwargs=None, **_extra):
    name = getattr(sender, "name", str(sender))
    celery_logger.info("Task START %s [id=%s]", name, task_id)


@task_success.connect
def _log_task_success(sender=None, result=None, **_extra):
    name = getattr(sender, "name", str(sender))
    celery_logger.debug("Task COMPLETED %s", name)


@task_retry.connect
def _log_task_retry(sender=None, request=None, reason=None, **_extra):
    name = getattr(sender, "name", str(sender))
    tid = getattr(request, "id", "unknown")
    celery_logger.warning("Signal RETRY %s [id=%s]: %s", name, tid, reason)


@task_failure.connect
def _log_task_failure(sender=None, task_id=None, exception=None, **_extra):
    name = getattr(sender, "name", str(sender))
    celery_logger.error("Signal FAILURE %s [id=%s]: %s", name, task_id, exception)


@celery_app.task(name="fleetflow.ping_worker", bind=True)
def ping_worker_task(self, message: str = "pong") -> dict:
    """Lightweight diagnostic task to verify Redis + Celery Worker end-to-end execution."""
    celery_logger.info("Executing ping_worker_task [id=%s] message=%s", self.request.id, message)
    return {
        "status": "ok",
        "task_id": self.request.id,
        "worker": self.request.hostname,
        "echo": message,
    }
