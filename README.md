# FleetFlow

**Fleet Management and Logistics Tracking Platform**

Infosys Springboard Internship · Midde Soumith · [Midde-Soumith branch](https://github.com/springboardmentor1210a/FleetFlow-Fleet-Management-Logistics-Tracking-Platform-/tree/Midde-Soumith)

[Live application](https://fleetflow-api-0qol.onrender.com/) · [API documentation](https://fleetflow-api-0qol.onrender.com/docs) · [Health check](https://fleetflow-api-0qol.onrender.com/api/health)

## Project overview

FleetFlow helps a dispatch team follow a shipment from vehicle assignment through delivery. Dispatchers can check capacity and availability before scheduling a trip. Drivers can report delays from their own workspace, and managers can review the resulting delivery history alongside maintenance and fuel records.

The application uses a shared PostgreSQL database. A driver’s actions update the shipment and trip together. A stopped trip keeps the vehicle reserved, and completing the delivery releases it for another assignment.

## Internship milestones

| Milestone | What the application supports |
| --- | --- |
| 1 · Core fleet management | JWT sign-in, role-based access, vehicle registration, availability and PostgreSQL migrations |
| 2 · Shipment tracking | Shipment creation, capacity checks, trip scheduling, route previews, map tracking, estimated arrival times and WebSocket updates |
| 3 · Maintenance and analytics | Driver licenses and attendance, service scheduling, inspection history, background reminders, fuel logs and performance reports |
| 4 · Integration and deployment | Responsive React interface, API tests, a combined Docker build and deployment on Render |

## Roles and permissions

| Role | Available actions |
| --- | --- |
| Fleet manager | Manage vehicles, drivers, trips, maintenance, fuel and user access. Review analytics and export reports. |
| Fleet admin | View operational records and activity. Add users and remove access while retaining history. Existing user passwords cannot be edited. |
| Dispatcher | Register vehicles, update availability, assign drivers, schedule shipments, track trips and handle delivery updates. |
| Driver | Mark personal attendance and manage assigned shipments. Start, stop, resume, report delays and confirm delivery. |

The API checks the signed-in user's role on each protected request. Drivers see only their assigned trips, including in the live tracking stream.

## Walk through a delivery

1. Sign in as the fleet admin. In **Operations → Access**, create a fleet manager, dispatcher and driver if they do not already exist.
2. As dispatcher, open **Fleet**, register a vehicle and assign the driver. Set the vehicle to **Available**.
3. In **Dispatch & tracking**, create a shipment with a weight within the vehicle's capacity. Assign the vehicle, choose a departure time and schedule the trip.
4. As driver, open **My shift**, select **Mark present** and start the shipment. Use **Stop shipment** and **Resume shipment** to pause and continue the trip. A delay report can include a reason.
5. As dispatcher, select **Track** to see the latest status, progress and estimated arrival. The GPS simulator advances the trip by 5% per step and automatically completes it at 100%.
6. To finish manually, select **Report completed delivery** as the driver. As fleet manager, review the result in **Operations → Activity** and download a delivery report.

## Tracking and reports

- **Tracking** uses authenticated WebSocket snapshots every two seconds. GPS points can come from the simulator or the authenticated location API. The map uses Leaflet and OpenStreetMap.
- **Routing** defaults to straight-line estimates in the Render configuration. The fallback assumes 40 km/h. A TomTom API key enables provider-based routing and traffic data. Setting `ROUTING_OFFLINE=false` allows the public OSRM service as a road-routing fallback.
- **Maintenance** covers oil changes, tire replacement, engine service, brake service and general inspections. Celery checks every minute for overdue work and services due within seven days.
- **Analytics** include fleet utilization, delivery completion, planned arrival error, driver trip counts and fuel intensity in liters per 100 km. Fuel entries are recorded manually.
- **Reports** cover fleet, fuel, driver performance, delivery and maintenance. Each is available in PDF and Excel.

## Architecture and technology

```mermaid
flowchart LR
    Browser[React and Vite] -->|HTTPS and WebSocket| API[FastAPI and Uvicorn]
    API --> DB[(PostgreSQL)]
    Beat[Celery Beat] --> Queue[(Redis)]
    Queue --> Worker[Celery worker]
    Worker --> DB
```

The root [Dockerfile](Dockerfile) builds the React frontend with Node.js 22. FastAPI serves the compiled files and API from one address. The Python 3.12 container runs the API and Celery worker together. SQLAlchemy handles persistence, Alembic applies migrations and Pydantic validates requests.

| Path | Purpose |
| --- | --- |
| [frontend/src](frontend/src) | React pages, driver workspace, dispatch map and API client |
| [backend/app/api](backend/app/api) | Authentication, fleet operations, shipments and live tracking |
| [backend/app/jobs.py](backend/app/jobs.py) | Maintenance reminders and optional notification adapters |
| [backend/alembic](backend/alembic) | Database migrations |
| [backend/tests](backend/tests) | API and workflow tests |
| [render.yaml](render.yaml) | Render web service, PostgreSQL and Redis configuration |

## Run locally on Windows

Install Git and Docker Desktop with Linux containers enabled. Start Docker Desktop, then open PowerShell in VS Code.

```powershell
git clone --branch Midde-Soumith --single-branch https://github.com/springboardmentor1210a/FleetFlow-Fleet-Management-Logistics-Tracking-Platform-.git FleetFlow
cd FleetFlow
```

The included Compose file starts the web service, PostgreSQL and Redis for local testing. The following commands generate a temporary secret and expose the web service only on your computer.

```powershell
$env:FF_TEST_SECRET = [guid]::NewGuid().ToString("N")
$ports = @"
services:
  api:
    ports:
      - "127.0.0.1:8080:10000"
"@
$ports | docker compose -p fleetflow-local -f backend/test-deployment.yaml -f - up -d --build --wait
```

Open [localhost:8080](http://localhost:8080/) and sign in as `admin@example.com`. Run `$env:FF_TEST_SECRET` in the same PowerShell session to see the local password. The application applies migrations and creates the administrator on startup.

### Verify and stop

```powershell
Invoke-RestMethod http://localhost:8080/api/health
docker compose -p fleetflow-local -f backend/test-deployment.yaml exec -T api python -m pytest -q -p no:cacheprovider
docker compose -p fleetflow-local -f backend/test-deployment.yaml down
```

The local test stack uses a disposable database. Keep the same PowerShell session open until you stop it. Stopping it with `down` removes its containers and local test records. The Render deployment has its own database.

## Deploy on Render

1. In Render, create a **Blueprint** and select this repository and the **Midde-Soumith** branch. Use the root `render.yaml`.
2. Enter an administrator email and a unique password of at least 12 characters in the Render dashboard. Keep credentials out of Git.
3. Review the services and deploy. Render supplies the database and Redis connection strings and generates the JWT signing key.
4. Check `/api/health`, open the public home page and sign in. Create additional accounts under **Operations → Access**.

The free web service can sleep after inactivity, so the first request may take longer. Free Render PostgreSQL databases expire after 30 days. Check the database dashboard for the current expiration date. [Render free-tier limits](https://render.com/docs/free)

## License

[MIT License](LICENSE)
