# FleetFlow — Celery Background Job Processing & Redis Guide

This document describes the **Celery + Redis** background job processing architecture implemented for **Milestone 3 (Week 5 & 6)** of the FleetFlow platform.

---

## 1. Architecture & Package Layout

All background processing lives under `backend/app/tasks/`:

| File | Responsibility |
| :--- | :--- |
| `backend/app/tasks/celery_app.py` | Celery application instance (`fleetflow_tasks`), Redis broker/result backend config, Beat schedule, signal logging (`task_prerun`, `task_success`, `task_retry`, `task_failure`), `get_celery_health()`, and `ping_worker_task`. |
| `backend/app/tasks/base.py` | `FleetFlowBaseTask` base class providing automatic exponential-backoff retries (`max_retries=3`), scoped SQLAlchemy sessions (`db_session()`), and structured error logging. |
| `backend/app/tasks/maintenance_tasks.py` | `fleetflow.scan_maintenance_reminders`: scans `MaintenanceRecord` & `Vehicle` service intervals, promotes past-due tickets to `Overdue`, creates deduplicated `Notification` rows, and queues email alerts. |
| `backend/app/tasks/shipment_tasks.py` | `fleetflow.monitor_delayed_shipments`: monitors active shipments (`Assigned`, `In Transit`, `Delayed`), detects ETA SLA breaches or stalled transit, updates shipment status & `ShipmentEvent` timeline, and dispatches alerts. |
| `backend/app/tasks/analytics_tasks.py` | `fleetflow.process_fuel_analytics`: aggregates `FuelLog` & `Vehicle` metrics, identifies >12% efficiency drift anomalies, writes `fuel_analytics_summary` to Redis, and logs telemetry batches to MongoDB. |
| `backend/app/tasks/health_tasks.py` | `fleetflow.run_vehicle_health_checks` & `fleetflow.step_simulated_telemetry`: recalculates composite `Vehicle.health_score` values, caches `vehicle_health_summary` in Redis, flags critical vehicles (`< 75`), and steps demo telemetry. |
| `backend/app/tasks/notification_tasks.py` | `fleetflow.send_email_notification` & `fleetflow.test_retry_recovery`: asynchronous email delivery via SMTP (with graceful unconfigured status) and retry/backoff verification. |

---

## 2. Environment Variables (`backend/.env`)

```env
DATABASE_URL=postgresql+psycopg2://fleetflow:fleetflow_secret@localhost:5432/fleetflow
REDIS_URL=redis://localhost:6379/0
CELERY_BROKER_URL=redis://localhost:6379/1
CELERY_RESULT_BACKEND=redis://localhost:6379/2
CELERY_TIMEZONE=Asia/Kolkata
CELERY_TASK_ALWAYS_EAGER=false
```

---

## 3. Celery Beat Schedule

Configured in `backend/app/tasks/celery_app.py` (`timezone="Asia/Kolkata"`):

| Schedule Key | Celery Task Name | Cadence | Purpose |
| :--- | :--- | :--- | :--- |
| `automatic-maintenance-reminders-30m` | `fleetflow.scan_maintenance_reminders` | Every 30 min (`*/30`) | Maintenance reminders & overdue ticket promotion |
| `automatic-delayed-shipment-monitoring-5m` | `fleetflow.monitor_delayed_shipments` | Every 5 min (`*/5`) | ETA SLA breach & stalled shipment detection |
| `background-fuel-analytics-15m` | `fleetflow.process_fuel_analytics` | Every 15 min (`*/15`) | Fleet fuel consumption & efficiency anomaly caching |
| `periodic-vehicle-health-checks-1h` | `fleetflow.run_vehicle_health_checks` | Hourly (`minute=0`) | Composite vehicle health scoring & critical alerts |
| `step-simulated-telemetry-30s` | `fleetflow.step_simulated_telemetry` | Every 30 seconds | Simulated India highway GPS step |

---

## 4. Starting & Monitoring Workers

### Option A: Docker Compose (Recommended for Full Stack)
```bash
docker compose up --build -d postgres redis backend celery_worker celery_beat
docker compose logs -f celery_worker celery_beat
```

### Option B: Local Manual Run

1. **Start Redis** (Linux/macOS/WSL/Windows Redis):
   ```bash
   redis-server --port 6379
   redis-cli ping   # Expected: PONG
   ```

2. **Start FastAPI Backend** (from `backend/`):
   ```bash
   python -m uvicorn app.main:app --reload --port 8000
   ```

3. **Start Celery Worker** (from `backend/`):
   - **Linux / macOS / Docker**:
     ```bash
     celery -A app.tasks.celery_app.celery_app worker --loglevel=info --concurrency=2
     ```
   - **Windows** (`--pool=solo` required by Celery on Windows):
     ```bash
     python -m celery -A app.tasks.celery_app.celery_app worker --loglevel=info --pool=solo
     ```

4. **Start Celery Beat Scheduler** (from `backend/`):
   ```bash
   python -m celery -A app.tasks.celery_app.celery_app beat --loglevel=info -s celerybeat-schedule
   ```

### Monitoring Commands & Endpoints
- **CLI Inspection**:
  ```bash
  python -m celery -A app.tasks.celery_app.celery_app inspect ping
  python -m celery -A app.tasks.celery_app.celery_app inspect active
  python -m celery -A app.tasks.celery_app.celery_app inspect scheduled
  python -m celery -A app.tasks.celery_app.celery_app inspect registered
  ```
- **REST API Endpoints**:
  - `GET /api/v1/system/health` — includes `celery.broker_status`, `active_workers`, and `scheduled_jobs`.
  - `GET /api/v1/tasks/worker-health` — live Redis broker & Celery worker ping.
  - `POST /api/v1/tasks/trigger/{task_key}` — trigger `ping`, `maintenance_reminders`, `delayed_shipments`, `fuel_analytics`, `vehicle_health`, `send_email`, or `retry_test`.
  - `GET /api/v1/tasks/status/{task_id}` — poll Redis result backend for task completion & payload.
- **Persistent Task Log File**: `backend/logs/celery_tasks.log` (rotating 5 MB × 3 backups).
