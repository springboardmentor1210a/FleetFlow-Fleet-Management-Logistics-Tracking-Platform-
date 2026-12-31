# FleetFlow | Final project report

31 December 2026

## FleetFlow

Fleet management and delivery tracking  /  Executive summary

### Abstract

FleetFlow connects the people who maintain vehicles, plan trips and deliver shipments. A dispatcher assigns a vehicle and driver to a shipment. The driver then reports progress and location, giving managers a shared record of what happened and when.

Register fleet -> Assign trip -> Track delivery -> Review results

### Problem and objectives

A vehicle list alone cannot tell a dispatcher who is driving, whether a delivery is late or when a location was last reported. The project brings those decisions into one application. Its objectives are to control access by role, preserve shipment history and make maintenance and delivery exceptions visible.

### Scope and approach

The team can use the web interface to manage vehicles, drivers, attendance, fuel, service schedules and shipments. The API enforces permissions and records operational changes. Managers can review trends and export reports. Location sharing depends on the driver's browser and permission.

### Assessment

The local frontend and API responded successfully, all 19 backend tests passed and the frontend production build completed. These results support a local demonstration. Live delivery integrations, scheduled processing and deployment under operational load remain unverified.

## People and workflows

Access decisions and the shipment lifecycle

### Account approval

An Administrator reviews Fleet Manager applications. A Fleet Manager reviews driver applications. A pending request does not confer access. The login page no longer displays sample credentials. Removing that hint leaves existing account records unchanged.

### Responsibilities

Administrators manage access and fleet operations. Fleet Managers maintain vehicle and driver records, review attendance, plan service and coordinate trips. Dispatchers create and assign shipments and manage routes. Drivers view their assignments and report status and location.

### Example delivery

A dispatcher records a shipment, selects a driver and vehicle, and schedules departure. Where Google Routes is configured, the dispatcher can request a stop order and traffic-aware arrival estimate. The driver starts the trip and shares location from Live Tracking. A delay and subsequent recovery become part of the shipment history.

Created -> Assigned -> In Transit -> Delivered

### Exceptions and closure

Created and Assigned shipments can be cancelled. In Transit shipments can become Delayed or Delivered. A Delayed shipment can resume transit, be delivered or be cancelled. Delivered and Cancelled are terminal states. The API checks transitions so a completed trip cannot return to active dispatch through a normal status update.

### Maintenance workflow

A manager schedules service against a vehicle and updates the service status as work progresses. Upcoming and overdue alerts help identify vehicles needing attention. The maintenance report supports follow-up across the fleet.

## System architecture

Browser interface, API services, storage and background processing

React + Vite -> FastAPI -> SQLAlchemy -> PostgreSQL

### Browser and API

React presents role-specific pages for fleet monitoring, dispatch, tracking and reports. During development, Vite serves the frontend on port 5173 and proxies API requests to FastAPI on port 8000. Request schemas validate input before route handlers perform business operations.

### Authentication and authorization

The backend verifies password hashes and issues expiring JSON Web Tokens. Protected routes resolve the current user and enforce role permissions. Report filtering also limits the operational data available to dispatchers. The current sign-in flow uses credentials. A regression test confirms that Google login was removed.

### Location updates

Drivers submit browser coordinates for assigned shipments. Live Tracking uses an authenticated WebSocket and can fall back to REST polling every 30 seconds. Fleet and delivery dashboards refresh every eight seconds. A stale location can indicate that the browser stopped sharing, even if the vehicle is still moving.

### Background jobs and alerts

Redis queues work for Celery workers. Celery Beat schedules hourly maintenance and shipment risk checks. In local development, manual tasks can run in the API process when fallback is enabled. Failure and success records support review of past runs. Email, SMS and browser push require separate provider configuration.

### Deployment paths

Docker Compose defines the database, web services and queue components. The reviewed session ran the frontend and API directly on Windows. Docker was unavailable and the Celery worker and scheduler were not started for this review.

## Data and reporting

13 mapped tables  /  16 Alembic migration files

### Identity and attendance

users holds account and role information. account_registrations records applications and review decisions separately from active accounts. driver_attendance stores daily attendance so managers can review staffing by date.

### Fleet records

vehicles identifies the fleet assets used in dispatch. fuel_records and maintenance_schedules associate running costs and planned service with individual vehicles. Keeping multiple records per vehicle allows managers to review changes over time.

### Shipment history

shipments links a delivery to its assigned driver and vehicle and holds its current operational state. shipment_events records lifecycle changes. shipment_locations stores successive GPS reports. Separating these histories makes it possible to review the last reported position alongside the sequence of delivery events.

### Notifications and task records

notifications stores user-facing notices. notification_preferences records channel choices and push_subscriptions stores browser subscription information. background_job_runs records task execution and outcomes for troubleshooting.

### How to interpret the reports

Delivery insights include active and delayed shipments, near-term arrivals, on-time performance and shipments with a location reported in the last 15 minutes. A recent report establishes data freshness only. Managers should compare timestamps with trip status before treating a missing update as a delay.

### Exports and schema control

Excel and PDF exports cover fleet, fuel, driver, delivery and maintenance views. SQLAlchemy defines the application models. Alembic revisions 0001 through 0016 document schema changes from the initial fleet tables through driver registration.

## Verification and next steps

Local checks performed on 31 December 2026

### Backend tests   /   19 passed in 12.018 seconds

Python unittest discovery ran 3 driver password tests, 7 registration and access tests, 5 background job tests, 2 notification tests and 2 reporting tests. Cases included rejected applications, incorrect passwords, recorded task failures, duplicate alerts, export generation and dispatcher data restrictions.

### Frontend and service checks

The frontend returned HTTP 200 and the API health endpoint reported healthy. Vite completed the production build in 13.59 seconds. Its JavaScript bundle measured 848.67 kB minified and 238.55 kB compressed with gzip. Vite warned that the minified chunk exceeded 500 kB. Loading large pages on demand could reduce initial download size.

### Remaining acceptance work

First, run a complete shipment across dispatcher and driver sessions, including invalid transitions, GPS permission denial and reconnects. Next, validate migrations on a clean PostgreSQL database and exercise Redis, Celery and hourly jobs. Finally, verify Google Routes, external notifications and backup recovery in a staging environment.

### Conclusion

FleetFlow supports the main workflow from fleet registration through delivery review. The checks establish that the application builds and selected backend rules behave as expected. Production readiness and measurable reductions in delivery time or operating cost require further evidence.

### Evidence and reproduction

Review README.md, backend/docs/requirements-traceability.md, backend/app/models.py, backend/app/routers, backend/alembic/versions and frontend/src/pages. With dependencies installed, run python -m unittest discover -s tests in backend using its virtual environment and npm run build in frontend.
