import logging
from datetime import datetime, timezone
from uuid import uuid4

import redis
from celery.result import AsyncResult
from kombu.exceptions import OperationalError as BrokerOperationalError
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from redis.exceptions import RedisError
from sqlalchemy.orm import Session

from app.celery_app import celery_app
from app.config import settings
from app.database import SessionLocal, get_db
from app.dependencies import require_roles
from app.models import BackgroundJobRun, MaintenanceSchedule, Shipment, User, UserRole, Vehicle
from app.tasks import generate_maintenance_alert_digest, generate_shipment_risk_summary


UNAVAILABLE_MESSAGE = "Background job queue is unavailable. Start Redis and the Celery worker."
ACTIVE_STATES = {"SUBMITTING", "PENDING", "STARTED", "RETRY"}
logger = logging.getLogger(__name__)


def _broker_client():
    return redis.Redis.from_url(
        settings.celery_broker_url,
        socket_connect_timeout=1,
        socket_timeout=1,
    )


def _result_backend_available() -> bool:
    if settings.celery_result_backend == settings.celery_broker_url:
        broker = _broker_client()
        try:
            broker.ping()
            return True
        except RedisError:
            return False
        finally:
            broker.close()

    backend = redis.Redis.from_url(
        settings.celery_result_backend,
        socket_connect_timeout=1,
        socket_timeout=1,
    )
    try:
        backend.ping()
        return True
    except RedisError:
        return False
    finally:
        backend.close()


def _execute_locally(task, task_id: str) -> None:
    db = SessionLocal()
    try:
        run = db.query(BackgroundJobRun).filter(BackgroundJobRun.task_id == task_id).first()
        if run is None:
            raise RuntimeError(f"Background job run {task_id} was not found.")

        run.status = "LOCAL_STARTED"
        db.commit()
        try:
            value = task.run()
        except Exception as exc:
            run.status = "LOCAL_FAILURE"
            run.error = str(exc) or exc.__class__.__name__
            logger.exception("Local background job %s failed", task_id)
        else:
            run.status = "LOCAL_SUCCESS"
            run.result_data = value if isinstance(value, dict) else {"value": value}
            run.error = None
        db.commit()
    finally:
        db.close()


def _dispatch(
    task,
    db: Session,
    user: User,
    background_tasks: BackgroundTasks,
) -> BackgroundJobRun:
    task_id = str(uuid4())
    run = BackgroundJobRun(
        task_id=task_id,
        task_name=task.name,
        requested_by_user_id=user.id,
        status="SUBMITTING",
    )
    db.add(run)
    db.commit()
    db.refresh(run)

    broker = _broker_client()
    try:
        broker.ping()
        result = task.apply_async(task_id=task_id, retry=False)
        run.status = result.status
        if result.successful():
            value = result.result
            run.result_data = value if isinstance(value, dict) else {"value": value}
            run.error = None
        elif result.failed():
            run.error = str(result.result) or result.result.__class__.__name__
        db.commit()
    except (BrokerOperationalError, RedisError) as exc:
        if settings.celery_local_fallback:
            run.status = "LOCAL_PENDING"
            db.commit()
            background_tasks.add_task(_execute_locally, task, task_id)
            return run
        run.status = "UNAVAILABLE"
        run.error = UNAVAILABLE_MESSAGE
        db.commit()
        raise HTTPException(
            status_code=503,
            detail=UNAVAILABLE_MESSAGE,
        ) from exc
    finally:
        broker.close()
    return run


def _run_data(run: BackgroundJobRun, requested_by: str | None = None) -> dict:
    return {
        "task_id": run.task_id,
        "task_name": run.task_name,
        "status": run.status,
        "requested_by": requested_by,
        "created_at": run.created_at,
        "updated_at": run.updated_at,
        "result": run.result_data,
        "error": run.error,
    }


def _refresh_run_from_backend(run: BackgroundJobRun, db: Session) -> None:
    recover_success_result = run.status == "SUCCESS" and run.result_data is None
    if run.status not in ACTIVE_STATES and not recover_success_result:
        return
    result = AsyncResult(run.task_id, app=celery_app)
    if recover_success_result and not result.ready():
        return
    run.status = result.state
    if result.successful():
        value = result.result
        run.result_data = value if isinstance(value, dict) else {"value": value}
        run.error = None
    elif result.failed():
        run.error = str(result.result)
    db.commit()


def _queue_health() -> dict:
    broker = _broker_client()
    broker_available = False
    queue_depth = None
    try:
        broker.ping()
        broker_available = True
        queue_depth = broker.llen(celery_app.conf.task_default_queue)
    except RedisError:
        pass
    finally:
        broker.close()
    result_backend_available = (
        broker_available
        if settings.celery_result_backend == settings.celery_broker_url
        else _result_backend_available()
    )

    workers = {}
    if broker_available:
        try:
            workers = celery_app.control.inspect(timeout=1).ping() or {}
        except (BrokerOperationalError, RedisError, TimeoutError):
            workers = {}

    schedules = []
    for name, entry in celery_app.conf.beat_schedule.items():
        interval = getattr(entry["schedule"], "run_every", entry["schedule"])
        interval_seconds = int(interval.total_seconds()) if hasattr(interval, "total_seconds") else int(interval)
        schedules.append({
            "name": name,
            "task": entry["task"],
            "interval_seconds": interval_seconds,
        })

    return {
        "broker_status": "online" if broker_available else "offline",
        "result_backend_status": "online" if result_backend_available else "offline",
        "worker_status": "online" if workers else ("offline" if broker_available else "unknown"),
        "workers": sorted(workers),
        "queue_name": celery_app.conf.task_default_queue,
        "queue_depth": queue_depth,
        "local_fallback_enabled": settings.celery_local_fallback,
        "beat_schedule": schedules,
        "checked_at": datetime.now(timezone.utc),
    }


def _job_history(limit: int, db: Session, result_backend_available: bool) -> dict:
    rows = (
        db.query(BackgroundJobRun, User.full_name)
        .outerjoin(User, BackgroundJobRun.requested_by_user_id == User.id)
        .order_by(BackgroundJobRun.created_at.desc())
        .limit(limit)
        .all()
    )
    for run, _ in rows:
        if not result_backend_available:
            break
        try:
            _refresh_run_from_backend(run, db)
        except (BrokerOperationalError, RedisError, TimeoutError):
            result_backend_available = False

    return {
        "result_backend_available": result_backend_available,
        "runs": [
            _run_data(run, requested_by)
            for run, requested_by in rows
        ],
    }


router = APIRouter(prefix="/api/jobs", tags=["Background Jobs"])
MANAGEMENT_ROLES = (UserRole.administrator, UserRole.fleet_manager)


@router.post("/maintenance-alerts/run")
def run_maintenance_alert_digest(
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGEMENT_ROLES)),
):
    run = _dispatch(generate_maintenance_alert_digest, db, user, background_tasks)
    return _run_data(run, user.full_name)


@router.post("/shipment-risks/run")
def run_shipment_risk_summary(
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGEMENT_ROLES)),
):
    run = _dispatch(generate_shipment_risk_summary, db, user, background_tasks)
    return _run_data(run, user.full_name)


@router.get("/health")
def job_queue_health(
    user: User = Depends(require_roles(*MANAGEMENT_ROLES)),
):
    return _queue_health()


@router.get("/history")
def job_history(
    limit: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGEMENT_ROLES)),
):
    health = _queue_health()
    return _job_history(limit, db, health["result_backend_status"] == "online")


@router.get("/overview")
def job_overview(
    limit: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGEMENT_ROLES)),
):
    health = _queue_health()
    history = _job_history(limit, db, health["result_backend_status"] == "online")
    if not history["result_backend_available"] and health["result_backend_status"] == "online":
        health["result_backend_status"] = "degraded"
    return {**health, **history}


@router.get("/readiness")
def logistics_outcome_readiness(
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGEMENT_ROLES)),
):
    vehicle_count = db.query(Vehicle).count()
    driver_count = db.query(User).filter(User.role == UserRole.driver).count()
    shipment_count = db.query(Shipment).count()
    maintenance_count = db.query(MaintenanceSchedule).count()
    outcomes = {
        "maintenance_and_drivers": vehicle_count > 0 and driver_count > 0 and maintenance_count > 0,
        "analytics_and_reporting": vehicle_count > 0 and shipment_count > 0,
        "operational_monitoring": shipment_count > 0,
        "end_to_end_workflows": vehicle_count > 0 and driver_count > 0 and shipment_count > 0 and maintenance_count > 0,
    }
    return {
        "outcomes": outcomes,
        "complete": all(outcomes.values()),
        "counts": {
            "vehicles": vehicle_count,
            "drivers": driver_count,
            "shipments": shipment_count,
            "maintenance_schedules": maintenance_count,
        },
    }


@router.get("/{task_id}")
def get_job_status(
    task_id: str,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*MANAGEMENT_ROLES)),
):
    run = db.query(BackgroundJobRun).filter(BackgroundJobRun.task_id == task_id).first()
    if run is None:
        raise HTTPException(status_code=404, detail="Background job not found")

    backend = redis.Redis.from_url(
        settings.celery_result_backend,
        socket_connect_timeout=1,
        socket_timeout=1,
    )
    result_backend_available = False
    try:
        backend.ping()
        result_backend_available = True
    except RedisError:
        pass
    finally:
        backend.close()

    if result_backend_available:
        try:
            _refresh_run_from_backend(run, db)
        except (BrokerOperationalError, RedisError, TimeoutError):
            result_backend_available = False
    data = _run_data(run)
    data["result_backend_available"] = result_backend_available
    return data
