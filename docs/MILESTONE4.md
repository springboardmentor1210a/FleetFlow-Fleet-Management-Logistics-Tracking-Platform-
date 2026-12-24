# FleetFlow final project report

## Project overview

FleetFlow is a fleet operations application for managing vehicles, drivers, shipments, trip schedules, maintenance and operational reporting. The React interface communicates with a FastAPI service backed by PostgreSQL. Redis and Celery support periodic maintenance and delivery notification jobs.

## Delivered capabilities

| Area | Workflow |
| --- | --- |
| Fleet and drivers | Register and filter vehicles and driver profiles |
| Shipments | Create shipments, record status changes and locations, review history |
| Scheduling | Assign a shipment, vehicle and eligible driver to a trip |
| Route planning | Compare distance and traffic-weighted routes on the sample network |
| Maintenance | Schedule service and record progress |
| Reporting | Review operational summaries, fuel records and CSV exports |
| Background jobs | Refresh maintenance alerts and delivery notifications |

## Architecture and runtime

The browser reaches the web container on port 8080 by default. The web server serves the built React application and forwards API and WebSocket requests to FastAPI. PostgreSQL stores application records on a named volume. A migration container applies Alembic revisions before the API starts. Celery workers consume Redis jobs and a single beat process schedules recurring work.

Shipment subscriptions are held in the API process. Run one API replica for live updates in this deployment. Scaling across replicas requires a shared event transport and further validation.

## Validation

Run the backend unit and workflow tests from `backend` with `python -m unittest discover -s tests -v`. Tests use an isolated SQLite database and exercise shipment history, scheduling, maintenance, fuel reporting, route comparison and input validation. Run `npm run build` from `frontend` to validate the production bundle.

For PostgreSQL and container checks, follow [Deployment](DEPLOYMENT.md). The SQLite tests do not establish PostgreSQL compatibility or browser behavior by themselves.

## Validation results

The local run passed five backend tests and the Vite production build. The Docker stack built successfully, the migration container exited with code 0, and the API and database health endpoints returned OK. The web sign-in screen loaded. Both maintenance and delivery notification jobs completed successfully on the worker with no operational records present.

A rollback-only demonstration against the containerized PostgreSQL database completed fleet and shipment creation, route comparison, trip scheduling, tracking, maintenance, fuel entry and analytics. It calls application functions directly and rolls back its sample records. Signed-in browser workflows and cloud hosting remain unverified.

## Usability and operational limits

Narrow screens use horizontally scrollable navigation and responsive content widths. Keyboard focus is visible on common controls. Maps need an internet connection for tiles. Browser location capture requires user permission and records a single point. Route distances, traffic, fuel and arrival times use illustrative inputs. The application has no continuous GPS device feed or live traffic integration.

## Demonstration

Use the [demonstration guide](DEMO.md) with a Fleet Manager account and sample records. Show a shipment progressing through its status history, route comparison, trip scheduling, maintenance and analytics. Confirm the deployed endpoint and record any exceptions before presenting.
