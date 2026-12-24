# FleetFlow milestone implementation

## Milestone 4

The full Docker stack is defined in [compose.yaml](compose.yaml). See the [deployment guide](docs/DEPLOYMENT.md), [final project report](docs/MILESTONE4.md) and [demonstration guide](docs/DEMO.md). Run backend tests from `backend` with `python -m unittest discover -s tests -v` and build the frontend with `npm run build`.

FleetFlow implementation for the Infosys Springboard Python internship.

## Current step

The project includes React and FastAPI applications, PostgreSQL with Alembic migrations, JWT sign-in and role checks, vehicle and driver management, shipment tracking, route planning, trip scheduling, and maintenance management. Milestone 3 analytics include fleet, shipment, trip and maintenance summaries; fuel logs and efficiency calculations; CSV reports; and Celery maintenance-alert jobs.

## Prerequisites

- Python 3.10 or newer
- Node.js and npm
- Git

## Run the FastAPI backend

From `backend`:

```powershell
py -V:3.14 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

These commands use the virtual environment directly, so PowerShell activation-policy settings do not need to change.

The API runs at `http://127.0.0.1:8000`. Interactive API documentation is available at `/docs`; the health check is `/api/health`.

## Run the React frontend

In another terminal, from `frontend`:

```powershell
npm install
npm run dev
```

Open the local URL printed by Vite. The dashboard loads vehicle counts from PostgreSQL. Fleet Management provides vehicle search and status filtering; Driver Management provides driver registration and listing; Trips & Shipments provides shipment creation, delivery status monitoring, and recorded location display.

## Environment setup

Copy `backend/.env.example` to `backend/.env` and replace the placeholder password with the password you created for `fleetflow_app`. Keep `.env` private and do not commit it.

The API database check is available at `/api/health/database` after the backend starts.

## Apply database migrations

From `backend`, with `.env` configured and PostgreSQL running:

```powershell
.\.venv\Scripts\python.exe -m alembic upgrade head
```

This applies pending migrations, including the `vehicles`, `users`, `drivers`, `shipments`, `shipment_status_events`, `shipment_locations`, `trips`, `maintenance_records`, `fuel_records` and `operational_alerts` tables. The migration history is stored in `migrations/versions`.

## Milestone 3 analytics and background alerts

Install the backend requirements after updating the project:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m alembic upgrade head
```

Fuel records are entered in **Analytics & Reports**. Enter the litres, receipt cost and, when available, the vehicle odometer. FleetFlow calculates fuel spend and derives km/L when it has two odometer readings for a vehicle. CSV export contains operational counts and fuel efficiency; no fuel values are invented.

Celery uses Redis as its broker. If Docker Desktop is installed, open a terminal in `backend` and start Redis:

```powershell
docker compose up -d redis
```

Keep the FastAPI server running in one terminal. In a second backend terminal, run the worker:

```powershell
.\.venv\Scripts\python.exe -m celery -A app.celery_app:celery_app worker --loglevel=INFO --pool=solo
```

In a third terminal, run the scheduler:

```powershell
.\.venv\Scripts\python.exe -m celery -A app.celery_app:celery_app beat --loglevel=INFO
```

Celery checks every 15 minutes for scheduled maintenance that is overdue, due today, or due in the next seven days, then saves the active alerts for the Analytics & Reports page. The page's **Run alert check** button queues the same job. Set `CELERY_BROKER_URL` in `backend/.env` to override `redis://127.0.0.1:6379/0`.

## Create the first Administrator

Install updated backend dependencies, apply migrations, and then create the first account:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m app.create_admin
```

The account command prompts for a name, email and password. It stores only a password hash. The local `backend/.env` contains the JWT signing key; keep that file private. Sign in from the dashboard. Vehicle and driver registration require the Administrator or Fleet Manager role.

If you forget the Administrator password, run `.\.venv\Scripts\python.exe -m app.reset_admin_password` from `backend`. The command prompts for the Administrator email and a new password without echoing the password.

## Milestone sequence

1. Initialize frontend and backend applications. (This scaffold.)
2. Add PostgreSQL configuration, SQLAlchemy models and Alembic migrations.
3. Add authentication and role-based access for Administrator, Fleet Manager, Dispatcher and Driver.
4. Implement vehicle and driver registration, availability and fleet dashboard.
5. Create a shipment with a unique tracking number, route labels and optional estimated delivery date.
6. Move shipments through allowed delivery statuses; every status change is saved with its timestamp and account ID.
7. Use “Record my GPS location” to request a one-time browser location and save coordinates for the selected shipment. The embedded OpenStreetMap view displays the latest saved point.
8. Continue with trip scheduling, continuous vehicle GPS feeds, route optimization, traffic-aware planning and ETA workflows.

Use sample data and environment variables for local development. Connect external maps, GPS, email, SMS or cloud services only after their credentials and requirements are confirmed.

## Shipment tracking notes

- Browser location is captured only after a user clicks the location button and grants permission. This is a one-time browser reading, not a continuous GPS device feed.
- Map tiles load from OpenStreetMap, so map display requires an internet connection. The map includes OpenStreetMap attribution. Use is subject to the [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/).
- Origin and destination are currently saved as labels. Address geocoding, trip scheduling, navigation, live device tracking and route optimization are not included in this step.

