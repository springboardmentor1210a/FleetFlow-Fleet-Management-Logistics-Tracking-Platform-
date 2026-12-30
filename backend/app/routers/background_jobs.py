from datetime import datetime
from zoneinfo import ZoneInfo

import redis

from celery.result import AsyncResult
from fastapi import APIRouter, Depends, HTTPException, status

from app.celery_app import celery_app
from app.dependencies.auth import get_current_user


router = APIRouter(
    prefix="/background-jobs",
    tags=["Background Jobs"]
)

TIMEZONE = "Asia/Kolkata"

# Only these roles can access Background Jobs.
ALLOWED_ROLES = {
    "administrator",
    "fleet manager",
    "dispatcher"
}


# =========================================================
# HELPER: CHECK USER PERMISSION
# =========================================================

def check_background_jobs_access(current_user):

    role = current_user.role

    # Support both string roles and enum roles.
    role_value = (
        role.value
        if hasattr(role, "value")
        else str(role)
    )

    normalized_role = role_value.strip().lower()

    if normalized_role not in ALLOWED_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access Background Jobs."
        )


# =========================================================
# HELPER: GET REDIS STATUS
# =========================================================

def get_redis_status():
    try:
        broker_url = celery_app.conf.broker_url

        connection = redis.Redis.from_url(
            broker_url,
            socket_connect_timeout=3,
            socket_timeout=3
        )

        connection.ping()
        connection.close()

        return {
            "connected": True,
            "status": "Connected"
        }

    except Exception as exc:
        return {
            "connected": False,
            "status": "Disconnected",
            "error": str(exc)
        }


# =========================================================
# HELPER: GET CELERY WORKER STATUS
# =========================================================

def get_worker_status():
    try:
        inspector = celery_app.control.inspect(
            timeout=3.0
        )

        workers = inspector.ping()

        if workers:
            return {
                "online": True,
                "status": "Connected",
                "workers": list(workers.keys())
            }

        return {
            "online": False,
            "status": "Offline",
            "workers": []
        }

    except Exception as exc:
        return {
            "online": False,
            "status": "Offline",
            "workers": [],
            "error": str(exc)
        }


# =========================================================
# HELPER: GET CELERY BEAT SCHEDULES
# =========================================================

def get_beat_status():
    schedules = []

    configured_schedules = (
        celery_app.conf.beat_schedule or {}
    )

    for schedule_name, details in configured_schedules.items():

        schedules.append({
            "name": schedule_name,
            "task": details.get("task"),
            "schedule": str(details.get("schedule"))
        })

    return {
        "status": (
            "Configured"
            if schedules
            else "Not Configured"
        ),
        "timezone": celery_app.conf.timezone or TIMEZONE,
        "schedules": schedules
    }


# =========================================================
# GET: BACKGROUND JOB SYSTEM STATUS
# =========================================================

@router.get("/status")
def get_background_job_status(
    current_user=Depends(get_current_user)
):

    check_background_jobs_access(current_user)

    return {
        "redis": get_redis_status(),
        "worker": get_worker_status(),
        "beat": get_beat_status(),
        "checked_at": datetime.now(
            ZoneInfo(TIMEZONE)
        ).isoformat()
    }


# =========================================================
# HELPER: SUBMIT CELERY TASK
# =========================================================

def submit_background_task(task_name, message):

    try:
        task = celery_app.send_task(task_name)

        return {
            "message": message,
            "task_id": task.id,
            "task_name": task_name,
            "status": "SUBMITTED"
        }

    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Unable to submit background task: {str(exc)}"
        )


# =========================================================
# POST: RUN UPCOMING MAINTENANCE CHECK
# =========================================================

@router.post("/run-upcoming")
def run_upcoming_maintenance(
    current_user=Depends(get_current_user)
):

    check_background_jobs_access(current_user)

    return submit_background_task(
        task_name="maintenance.send_upcoming_reminders",
        message="Upcoming maintenance check submitted successfully."
    )


# =========================================================
# POST: RUN OVERDUE MAINTENANCE CHECK
# =========================================================

@router.post("/run-overdue")
def run_overdue_maintenance(
    current_user=Depends(get_current_user)
):

    check_background_jobs_access(current_user)

    return submit_background_task(
        task_name="maintenance.send_overdue_alerts",
        message="Overdue maintenance check submitted successfully."
    )


# =========================================================
# POST: RUN DRIVER LICENCE EXPIRY CHECK
# =========================================================

@router.post("/run-licence-expiry")
def run_driver_licence_expiry(
    current_user=Depends(get_current_user)
):

    check_background_jobs_access(current_user)

    return submit_background_task(
        task_name="drivers.check_licence_expiry",
        message="Driver licence expiry check submitted successfully."
    )


# =========================================================
# GET: INDIVIDUAL CELERY TASK RESULT
# =========================================================

@router.get("/tasks/{task_id}")
def get_background_task(
    task_id: str,
    current_user=Depends(get_current_user)
):

    check_background_jobs_access(current_user)

    try:
        task_result = AsyncResult(
            task_id,
            app=celery_app
        )

        task_status = task_result.status
        ready = task_result.ready()
        successful = task_result.successful()

        result_data = None
        error_message = None

        if successful:
            result_data = task_result.result

        elif task_result.failed():
            error_message = str(task_result.result)

        return {
            "task_id": task_id,
            "status": task_status,
            "ready": ready,
            "successful": successful,
            "result": result_data,
            "error": error_message
        }

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to retrieve task status: {str(exc)}"
        )