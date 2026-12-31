# FleetFlow — Fleet and Delivery Operations

FleetFlow is a fleet management and logistics tracking platform. The implementation includes:

1. Project objectives and core logistics workflow documentation
2. System architecture and initial database schema
3. UI wireframes / operational workflow documentation
4. React + Vite frontend and FastAPI backend
5. JWT authentication and role-based access control
6. Fleet monitoring dashboard
7. Vehicle registration and management workflows
8. Driver account creation, profile updates, activation management and daily attendance
9. PostgreSQL integration
10. Alembic database migrations
11. Shipment lifecycle, driver GPS reporting, delivery monitoring and trip scheduling
12. Traffic-aware multi-stop route optimization and ETA calculation through Google Routes API, using a future scheduled departure when available
13. Vehicle maintenance scheduling with overdue/upcoming alerts and exportable maintenance reports
14. Redis-backed Celery worker and Beat scheduler for maintenance and shipment background jobs
15. Google Identity Sign-In limited to verified Gmail accounts
16. In-app, email, SMS, and browser push notifications for maintenance, assignments, delivery, shipment status, and route changes
17. Fleet, fuel, driver, delivery, and maintenance reports with Excel and PDF exports
18. Administrator-created Fleet Manager accounts and approval-gated Fleet Manager registration

## UI design

The interface follows the approved FleetFlow reference direction:
- Deep navy / blue / purple gradient background
- Glassmorphism panels with cyan / electric-blue glow
- FleetFlow branding and persistent left navigation
- Dark glass login screen with split branding and sign-in panel
- Dashboard statistic cards, fleet utilization and shipment overview
- Vehicle table with search, Add Vehicle, edit and delete actions
- Driver directory and date-filtered attendance tracking
- Dedicated Background Jobs page for Celery task runs and status

The implementation uses CSS-built visual effects and a local SVG truck illustration. No external image URL is required.

Fleet and delivery dashboards refresh from the API every 8 seconds. The Live Tracking page receives shipment GPS and status changes over an authenticated WebSocket, with a 30-second REST fallback. Driver location sharing uses browser GPS, requires permission, and reports coordinates while the driver keeps Live Tracking open. This is not a hardware telematics integration.

## Architecture

```text
React + Vite
   | REST / JSON + JWT, WebSocket live updates
   v
FastAPI (routers, schemas, RBAC, services)
   |
SQLAlchemy ORM
   |
PostgreSQL
   ^
Alembic migrations
```

## Quick start with Docker

1. Copy `.env.example` to `.env`.
2. Set a strong `SECRET_KEY` and database password in `.env`.
3. Configure two Google Maps keys after enabling billing: `GOOGLE_MAPS_API_KEY` for the backend Routes API, and `VITE_GOOGLE_MAPS_API_KEY` for the browser Maps JavaScript API. Restrict the browser key to your app's HTTP referrers and Maps JavaScript API; restrict the backend key to the Routes API and your server.
4. Run:

```bash
docker compose up --build
```

5. Open the frontend at http://localhost:5173
6. API docs: http://localhost:8000/docs

The backend container waits for PostgreSQL, runs Alembic migrations, seeds demo users/vehicles if the database is empty, then starts FastAPI.

The Docker Compose setup also starts Redis, a Celery worker, and Celery Beat. Beat runs maintenance alert and shipment risk scans hourly. Administrators and Fleet Managers can trigger scans through:

- `POST /api/jobs/maintenance-alerts/run`
- `POST /api/jobs/shipment-risks/run`
- `GET /api/jobs/{task_id}`
- `GET /api/jobs/health` (Redis broker, Celery worker, result backend, queue depth and configured Beat schedules)
- `GET /api/jobs/history` and `GET /api/jobs/overview` (recent task runs and results)

In the UI, open **Background Jobs** from the navigation to inspect Redis/worker connectivity, queue depth and configured Beat schedules, run or rerun tasks, and review persistent task history and results. Manual task history is stored in the application database. Driver attendance is managed in **Drivers → Attendance**; managers can record Present, Late, Absent, or On Leave, with check-in and check-out times.

### Notifications

The **Notifications** page provides an in-app event inbox and opt-in email, SMS, and browser push channels. In-app notifications are generated for maintenance schedules and alerts, driver assignments, shipment status changes, delivery completion, and route changes. Email uses SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`, `SMTP_USE_TLS`); SMS uses Twilio (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`) and requires a phone number on the user's profile or notification preferences. Browser push uses a VAPID key pair (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`) and a browser permission/subscription. Set these values in root `.env` for Docker or `backend/.env` for local backend development, restart the backend, then users can opt in from **Notifications**. Failed optional-channel deliveries are recorded on the notification; they do not prevent the in-app alert from being stored.

### Demo accounts

| Role | Username | Password |
|---|---|---|
| Administrator | `admin` | `FleetFlow@123` |
| Fleet Manager | `manager` | `FleetFlow@123` |
| Dispatcher | `dispatcher` | `FleetFlow@123` |
| Driver | `driver` | `FleetFlow@123` |

Change these demo credentials and the JWT secret before any shared or production deployment. Demo users are created only when the users table is empty.

### Role-specific access

Select the matching role portal at `/login` before signing in. The server verifies that the account's role matches the selected portal.

| Role | Main access |
|---|---|
| Administrator | All FleetFlow pages and management actions, including vehicle deletion, Fleet Manager accounts, and registration approvals |
| Fleet Manager | Fleet, drivers and attendance, shipments, assignments, maintenance, reports, fuel, and background jobs |
| Dispatcher | Read-only fleet/vehicle views, shipments, dispatch assignments, live tracking, and operational reports |
| Driver | Own dashboard, assigned shipments and vehicle, live GPS sharing, personal attendance check-in/out, and settings |

Page navigation is role-filtered, direct page routes are protected in the frontend, and sensitive API operations also enforce role permissions on the backend.

Fleet Managers can request access from the Fleet Manager login page. These requests do not create login-capable accounts until an Administrator approves them from **Drivers → Fleet Managers**. The registration page checks the decision and signs the applicant in after approval. Administrators can also create active Fleet Manager accounts directly from that page.

### Reports and exports

The **Reports** page includes fleet utilization, fuel consumption, driver performance, delivery performance, and maintenance reports with 7-, 30-, 90-day, and all-history filters. Administrators and Fleet Managers can view/export all report categories; Dispatchers can view fleet and delivery reports. Use **Export PDF** or **Export Excel** to download a PDF report or a multi-sheet `.xlsx` workbook.

### Google Gmail sign-in setup

1. In Google Cloud Console, create an OAuth 2.0 Client ID for a Web application.
2. Add `http://localhost:5173` as an authorized JavaScript origin for local development.
3. Set `VITE_GOOGLE_OAUTH_CLIENT_ID` in the project root `.env`.
4. Set the same client ID as `GOOGLE_OAUTH_CLIENT_ID` in `backend/.env`.
5. Restart the frontend and backend.

FleetFlow accepts only Google accounts with a verified `@gmail.com` email. Existing FleetFlow users are matched by email. A new Gmail account is provisioned automatically with the Driver role and an inactive password that cannot be used for username/password login.

## Local development without Docker

### Backend

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload
```

Set `DATABASE_URL` in `backend/.env` to your local PostgreSQL database.
Set `GOOGLE_MAPS_API_KEY` in `backend/.env` to enable traffic-aware route optimization. Set `VITE_GOOGLE_MAPS_API_KEY` in the project root `.env` to display live shipment positions and optimized routes on the tracking map. The browser key is visible to users, so restrict it by HTTP referrer and API.

For local development, manual background-job runs fall back to the API process when Redis is unavailable and are still saved in task history. These runs are marked as local and do not use Celery. To enable the distributed queue and hourly schedules locally, start Redis from the project root with `docker compose up -d redis`, then run these commands from the `backend` directory in separate terminals:

```bash
celery -A app.celery_app.celery_app worker --loglevel=info
celery -A app.celery_app.celery_app beat --loglevel=info
```

The Redis port is bound to localhost for local development. The Docker Compose backend disables local fallback by default so queue outages remain visible.

On Windows without Docker, use a Redis-compatible local service such as Memurai listening on `localhost:6379`. Run the Celery worker with `--pool=solo` (the default prefork pool is not supported on Windows); Beat can run with the command above.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Vite proxies `/api` requests to `http://localhost:8000`.

## Main API endpoints

- `POST /api/auth/login` — username/password, returns JWT
- `POST /api/auth/register` — request Fleet Manager access; account remains pending until administrator approval
- `GET /api/auth/register/{registration_id}/status` — check a registration using its private `X-Registration-Token`; returns a login token after approval
- `GET /api/auth/registrations` and `POST /api/auth/registrations/{id}/approve|reject` — Administrator-only registration review
- `GET /api/auth/me` — current authenticated user
- `POST /api/auth/change-password` — change the signed-in Driver's password after verifying the current password
- `GET /api/dashboard/summary` — fleet KPIs and utilization
- `GET /api/shipments` — list shipments (drivers see only their assignments)
- `GET /api/shipments/insights` — delivery, delay, on-time and recent GPS metrics
- `POST /api/shipments` — create and optionally assign a shipment
- `PATCH /api/shipments/{id}` — assign or reassign a driver / vehicle and update ETA
- `POST /api/shipments/{id}/status` — record an allowed shipment status transition
- `POST /api/shipments/{id}/location` — record a driver GPS update
- `WS /api/ws/tracking` — authenticated live shipment updates; send `{ "type": "authenticate", "token": "<JWT>" }` immediately after connecting
- `GET /api/shipments/{id}/locations` — read shipment location history
- `POST /api/shipments/{id}/optimize-route` — optimize stops, calculate traffic-aware ETA from scheduled departure or current time, and publish the result
- `GET /api/maintenance` — list vehicle maintenance schedules (Administrator / Fleet Manager)
- `POST /api/maintenance` — schedule vehicle service (Administrator / Fleet Manager)
- `PATCH /api/maintenance/{id}` — reschedule service or advance it through Scheduled, In Progress, Completed, or Cancelled
- `GET /api/shipments` and `PATCH /api/shipments/{id}` — dispatch assignments for shipment drivers and vehicles (Administrator / Fleet Manager / Dispatcher)
- `GET /api/vehicles` — list/search vehicles
- `POST /api/vehicles` — register vehicle (Administrator / Fleet Manager)
- `GET /api/vehicles/{id}` — vehicle details
- `PATCH /api/vehicles/{id}` — update vehicle (Administrator / Fleet Manager)
- `DELETE /api/vehicles/{id}` — delete vehicle (Administrator only)
- `GET /api/users/drivers/manage` — list drivers (Administrator / Fleet Manager)
- `POST /api/users/drivers` and `PATCH /api/users/drivers/{id}` — create/update driver accounts (Administrator / Fleet Manager)
- `GET /api/users/fleet-managers` and `POST /api/users/fleet-managers` — list/create Fleet Manager accounts (Administrator only)
- `GET /health` — health check

## Roles and access

- Administrator: all functions, including vehicle and shipment management
- Fleet Manager: fleet and shipment management, assignment and route optimization
- Dispatcher: shipment creation, assignment, status management and route optimization
- Driver: read assigned shipments and report their status and GPS location
- Administrator / Fleet Manager: schedule vehicle maintenance and manage service status

Shipment statuses are Created, Assigned, In Transit, Delayed, Delivered, or Cancelled. Created shipments can be assigned or cancelled; Assigned shipments can enter transit or be cancelled; In Transit shipments can be delayed or delivered; Delayed shipments can resume transit, be delivered, or be cancelled. Delivered and Cancelled are terminal. The API validates status transitions, and driver coordinates and shipment status changes are stored with history. Delivery insights include active and delayed shipments, near-term ETAs, on-time rate and shipments reporting a location in the last 15 minutes. Route estimates and stop optimization require a valid Google Routes API key.

## Database

Tables:
- `users`
- `account_registrations`
- `vehicles`
- `shipments`
- `shipment_locations`
- `shipment_events`

Alembic migrations: `backend/alembic/versions/0001_initial_schema.py` and `backend/alembic/versions/0002_shipments_tracking.py`

## Validation checklist

- Login and JWT validation
- Role-aware frontend navigation and API authorization
- Vehicle registration, search, update and delete
- Driver account creation, profile edits, password reset and activation controls (Administrator / Fleet Manager)
- Shipment creation, role-checked assignment and status transitions
- Scheduled departure creation and rescheduling for trips
- Driver GPS reports, location history and delivery insights
- Google Routes optimization with configured API key
- Alembic migrations for fleet and shipment schemas
- Docker Compose service wiring
