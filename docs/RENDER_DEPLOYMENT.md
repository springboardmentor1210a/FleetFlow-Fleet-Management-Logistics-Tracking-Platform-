# FleetFlow free Render demo

The `render.yaml` Blueprint runs the Docker web app, Celery worker and scheduler together on a free web instance, with free PostgreSQL and Redis-compatible Key Value. The frontend and API share the same origin.

## Deploy

1. In the Render dashboard, create a Blueprint and select the FleetFlow repository and deployment branch.
2. Review the plan summary. All three resources should show **Free**. Apply the Blueprint.
3. Wait for `fleetflow-demo` to become available and open its `onrender.com` URL.
4. Sign in as `admin@fleetflow.example`. The generated `DEMO_ADMIN_PASSWORD` value is in the web service’s Render environment page. Keep it private. The first startup creates this account in the empty database.
5. Check `/api/health` and `/api/health/database`, then demonstrate the application.

## Demo limitations

Free web instances spin down after inactivity. The first request can take time to wake the app, and background jobs run only while it is awake. Free PostgreSQL expires 30 days after creation. Free Key Value has no persistence. The cloud database starts empty and does not include local Docker data. Render may limit free resource availability by workspace.

The existing `compose.yaml` remains available for local Docker use. This demo configuration is unsuitable for continuous production workloads.
