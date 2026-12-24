# Deployment and operations

## Local Docker deployment

Install Docker with Compose support. From the repository root, copy `.env.example` to `.env` and replace the placeholder values with local values. Keep the file private. Set `WEB_PORT` if port 8080 is occupied and update `FRONTEND_ORIGIN` to match the browser origin.

~~~powershell
docker compose up --build -d
docker compose ps
Invoke-RestMethod http://localhost:8080/api/health
Invoke-RestMethod http://localhost:8080/api/health/database
~~~

Open http://localhost:8080. The migration service should exit successfully. The API, web, database, Redis, worker and beat services should be running.

The backend image includes the upstream `pwdlib` 0.4.2 wheel in `backend/vendor` to handle intermittent package-index failures for that dependency. Its license is included in the wheel. Other dependencies are installed from the package index during the build.

Create the first account interactively from the running API container.

~~~powershell
docker compose exec api python -m app.create_admin
~~~

Use the account and role appropriate to the demonstration. Fleet Manager access is needed for the full operational screens. Account provisioning for additional roles depends on the existing application administration process.

## Cloud host deployment

The same Compose stack can run on a provisioned Linux VM with Docker and Compose. Select a host and region with sufficient CPU, memory and persistent disk for PostgreSQL and the application. Cloud provisioning, billing and public access depend on the chosen provider and account.

1. Transfer the repository to the provisioned host using the approved project distribution method.
2. Create the root `.env` on the host with deployment-specific values. Set `FRONTEND_ORIGIN` to the intended browser origin.
3. Arrange the public domain and HTTPS termination through the provider’s approved infrastructure process. Forward application and WebSocket traffic to the web service.
4. Run `docker compose up --build -d` and `docker compose ps` on the host.
5. Verify both health endpoints through the deployed web origin and complete the demonstration workflow.
6. Establish a database backup and restore procedure and confirm ownership before using the environment for operational data.

This repository supplies the application stack. A cloud account, provisioned host, domain and deployment approval are required for a live cloud endpoint.

## Routine operations

~~~powershell
docker compose logs --tail 100 api
docker compose logs --tail 100 worker
docker compose logs --tail 100 beat
docker compose logs --tail 100 migrate
docker compose stop
~~~

Stopping services preserves the named database volume. For an update, take a database backup, build the new images, apply migrations through the Compose migration service, and check health and workflow behavior. Review migration compatibility before rolling back a release.
