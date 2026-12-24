"""Background Task Management & Inspection API (Celery + Redis)."""

from typing import Optional
from celery.result import AsyncResult
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from app.core.database import get_db
from app.core.security import get_current_user, require_roles
from app.models import User
from app.tasks.analytics_tasks import execute_fuel_analytics_processing, process_fuel_analytics_task
from app.tasks.celery_app import celery_app, get_celery_health, is_broker_reachable, ping_worker_task
from app.tasks.health_tasks import (
    execute_vehicle_health_checks,
    run_vehicle_health_checks_task,
    step_simulated_telemetry_task,
)
from app.tasks.maintenance_tasks import execute_maintenance_reminder_scan, scan_maintenance_reminders_task
from app.tasks.notification_tasks import send_email_notification_task, verify_retry_recovery_task
from app.tasks.shipment_tasks import execute_delayed_shipment_monitoring, monitor_delayed_shipments_task
from sqlalchemy.orm import Session

router = APIRouter(prefix="/tasks", tags=["Background Tasks (Celery)"])


class EmailTaskRequest(BaseModel):
    recipient_email: str
    subject: str = "FleetFlow Operational Alert"
    body: str = "Background email notification test from FleetFlow Celery worker."


@router.get("/worker-health")
def worker_health(current_user: User = Depends(get_current_user)):
    """Check Redis broker connectivity, active Celery workers, and Beat schedule."""
    return get_celery_health()


@router.get("/status/{task_id}")
def get_task_status(task_id: str, current_user: User = Depends(get_current_user)):
    """Inspect Celery task execution state and result stored in Redis."""
    if not is_broker_reachable():
        raise HTTPException(status_code=503, detail="Redis broker/result backend is unreachable.")

    res = AsyncResult(task_id, app=celery_app)
    payload = {
        "task_id": task_id,
        "state": res.state,
        "ready": res.ready(),
        "successful": res.successful() if res.ready() else None,
    }
    if res.ready():
        if res.successful():
            payload["result"] = res.result
        else:
            payload["error"] = str(res.result)
    return payload


@router.post("/trigger/{task_key}", status_code=202)
def trigger_background_task(
    task_key: str,
    sync_fallback: bool = Query(False, description="Run synchronously only if explicitly requested when Redis is offline"),
    email_payload: Optional[EmailTaskRequest] = None,
    current_user: User = Depends(require_roles("Administrator", "Fleet Manager", "Dispatcher")),
    db: Session = Depends(get_db),
):
    """Dispatch a FleetFlow background task to the Celery + Redis queue."""
    broker_up = is_broker_reachable()
    if not broker_up and not sync_fallback:
        raise HTTPException(
            status_code=503,
            detail="Redis Celery broker is unreachable. Start Redis and Celery worker, or pass ?sync_fallback=true.",
        )

    if task_key == "ping":
        if broker_up:
            task = ping_worker_task.delay("FleetFlow Celery Live Check")
            return {"queued": True, "broker": "redis", "task_id": task.id, "task_name": ping_worker_task.name}
        return {"queued": False, "mode": "sync_fallback", "result": {"status": "ok", "echo": "sync"}}

    if task_key == "maintenance_reminders":
        if broker_up:
            task = scan_maintenance_reminders_task.delay()
            return {"queued": True, "broker": "redis", "task_id": task.id, "task_name": scan_maintenance_reminders_task.name}
        return {"queued": False, "mode": "sync_fallback", "result": execute_maintenance_reminder_scan(db, dispatch_async_email=False)}

    if task_key == "delayed_shipments":
        if broker_up:
            task = monitor_delayed_shipments_task.delay()
            return {"queued": True, "broker": "redis", "task_id": task.id, "task_name": monitor_delayed_shipments_task.name}
        return {"queued": False, "mode": "sync_fallback", "result": execute_delayed_shipment_monitoring(db, dispatch_async_email=False)}

    if task_key == "fuel_analytics":
        if broker_up:
            task = process_fuel_analytics_task.delay()
            return {"queued": True, "broker": "redis", "task_id": task.id, "task_name": process_fuel_analytics_task.name}
        return {"queued": False, "mode": "sync_fallback", "result": execute_fuel_analytics_processing(db)}

    if task_key == "vehicle_health":
        if broker_up:
            task = run_vehicle_health_checks_task.delay()
            return {"queued": True, "broker": "redis", "task_id": task.id, "task_name": run_vehicle_health_checks_task.name}
        return {"queued": False, "mode": "sync_fallback", "result": execute_vehicle_health_checks(db, dispatch_async_email=False)}

    if task_key == "simulated_telemetry":
        if broker_up:
            task = step_simulated_telemetry_task.delay()
            return {"queued": True, "broker": "redis", "task_id": task.id, "task_name": step_simulated_telemetry_task.name}
        from app.services.telemetry_sim import step_simulated_telemetry
        return {"queued": False, "mode": "sync_fallback", "result": {"updated_vehicles": len(step_simulated_telemetry(db))}}

    if task_key == "send_email":
        req = email_payload or EmailTaskRequest(recipient_email=current_user.email)
        if broker_up:
            task = send_email_notification_task.delay(
                recipient_email=req.recipient_email,
                subject=req.subject,
                body=req.body,
                category="System Alert",
                severity="info",
                target_role=current_user.role,
            )
            return {"queued": True, "broker": "redis", "task_id": task.id, "task_name": send_email_notification_task.name}
        raise HTTPException(status_code=503, detail="Email background task requires Redis + Celery worker.")

    if task_key == "retry_test":
        if broker_up:
            task = verify_retry_recovery_task.delay(fail_first_attempt=True)
            return {"queued": True, "broker": "redis", "task_id": task.id, "task_name": verify_retry_recovery_task.name}
        raise HTTPException(status_code=503, detail="Retry verification requires Redis + Celery worker.")

    raise HTTPException(
        status_code=404,
        detail=f"Unknown task_key '{task_key}'. Valid keys: ping, maintenance_reminders, delayed_shipments, fuel_analytics, vehicle_health, simulated_telemetry, send_email, retry_test.",
    )
