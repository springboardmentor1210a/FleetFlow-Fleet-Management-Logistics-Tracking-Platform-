"""Unit and Integration Tests for FleetFlow Celery Tasks, Beat Schedule, Retries, and API Endpoints."""

import os
import tempfile
from datetime import datetime, timedelta, timezone
import pytest
from fastapi.testclient import TestClient

_tmp_db = os.path.join(tempfile.gettempdir(), "fleetflow_celery_test.db")
if os.path.exists(_tmp_db):
    os.remove(_tmp_db)
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db}"

from app.core.database import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Shipment, Vehicle  # noqa: E402
from app.tasks.celery_app import celery_app, ping_worker_task  # noqa: E402
from app.tasks.maintenance_tasks import execute_maintenance_reminder_scan  # noqa: E402
from app.tasks.shipment_tasks import execute_delayed_shipment_monitoring  # noqa: E402
from app.tasks.analytics_tasks import execute_fuel_analytics_processing  # noqa: E402
from app.tasks.health_tasks import execute_vehicle_health_checks  # noqa: E402
from app.tasks.notification_tasks import verify_retry_recovery_task  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _login_admin(client):
    res = client.post("/api/v1/auth/login", json={"email": "admin@fleetflow.in", "password": "Admin@123"})
    assert res.status_code == 200
    return res.json()["access_token"]


def test_celery_app_configuration_and_beat_schedule():
    assert celery_app.main == "fleetflow_tasks"
    assert celery_app.conf.timezone == "Asia/Kolkata"
    assert celery_app.conf.task_acks_late is True
    expected_schedules = {
        "automatic-maintenance-reminders-30m",
        "automatic-delayed-shipment-monitoring-5m",
        "background-fuel-analytics-15m",
        "periodic-vehicle-health-checks-1h",
        "step-simulated-telemetry-30s",
    }
    assert expected_schedules.issubset(set(celery_app.conf.beat_schedule.keys()))
    registered = set(celery_app.tasks.keys())
    for task_name in (
        "fleetflow.scan_maintenance_reminders",
        "fleetflow.monitor_delayed_shipments",
        "fleetflow.process_fuel_analytics",
        "fleetflow.run_vehicle_health_checks",
        "fleetflow.send_email_notification",
        "fleetflow.step_simulated_telemetry",
        "fleetflow.ping_worker",
        "fleetflow.test_retry_recovery",
    ):
        assert task_name in registered


def test_domain_task_executors_against_db(client):
    db = SessionLocal()
    try:
        # 1. Maintenance reminder scan
        maint_res = execute_maintenance_reminder_scan(db, dispatch_async_email=False)
        assert "scanned_records" in maint_res
        assert maint_res["scanned_records"] >= 1

        # 2. Delayed shipment monitoring: force an In Transit shipment past ETA
        ship = db.query(Shipment).filter(Shipment.status == "In Transit").first()
        assert ship is not None
        ship.eta = datetime.now(timezone.utc) - timedelta(hours=2)
        db.commit()

        ship_res = execute_delayed_shipment_monitoring(db, dispatch_async_email=False)
        assert ship_res["newly_flagged_delayed"] >= 1
        db.refresh(ship)
        assert ship.status == "Delayed"

        # 3. Fuel analytics processing
        fuel_res = execute_fuel_analytics_processing(db)
        assert fuel_res["status"] == "processed"
        assert fuel_res["fleet_avg_kmpl"] > 0

        # 4. Vehicle health checks
        health_res = execute_vehicle_health_checks(db, dispatch_async_email=False)
        assert health_res["vehicles_checked"] >= 1
        v_count = db.query(Vehicle).count()
        assert health_res["vehicles_checked"] == v_count
    finally:
        db.close()


def test_tasks_api_endpoints_and_system_health(client):
    token = _login_admin(client)
    headers = {"Authorization": f"Bearer {token}"}

    health = client.get("/api/v1/system/health")
    assert health.status_code == 200
    assert "celery" in health.json()
    assert "scheduled_jobs" in health.json()["celery"]

    wh = client.get("/api/v1/tasks/worker-health", headers=headers)
    assert wh.status_code == 200
    assert "broker_status" in wh.json()

    # Verify ping_worker_task & retry recovery in eager mode if needed
    prev_eager = celery_app.conf.task_always_eager
    celery_app.conf.task_always_eager = True
    try:
        res = ping_worker_task.apply(args=("unit-test",))
        assert res.get()["echo"] == "unit-test"

        retry_res = verify_retry_recovery_task.apply(args=(False,))
        assert retry_res.get()["status"] == "recovered"
    finally:
        celery_app.conf.task_always_eager = prev_eager
