# FleetFlow — Deployment & Configuration Guide

## 1. Local Development Setup (Zero External Dependencies)
### Backend (FastAPI + SQLite/PostgreSQL + Alembic)
```bash
cd backend
pip install -r requirements.txt
python -m alembic upgrade head
python -m uvicorn app.main:app --reload --port 8000
```
- Swagger API Docs: `http://127.0.0.1:8000/docs`
- On first startup, `seed_database` creates demo records for all 4 roles, Indian vehicles, drivers, shipments, maintenance tickets, and alerts.

### Frontend (React + Vite + Tailwind CSS)
```bash
cd frontend
npm install
npm run dev
```
- Open `http://localhost:5173`. Vite proxies `/api/*` and WebSocket `/api/v1/tracking/ws/*` to `http://127.0.0.1:8000`.

## 2. Full Production Stack with Docker Compose
Runs **PostgreSQL 16**, **Redis 7**, **MongoDB 7**, **FastAPI**, **Celery Worker**, **Celery Beat**, and **Nginx React Frontend**:
```bash
docker compose up --build -d
```

## 3. External API Credentials Configuration (`backend/.env`)
All sensitive keys stay strictly on the backend and are never bundled into frontend code:
- `GOOGLE_MAPS_API_KEY`: Optional Google Maps Directions/Traffic enrichment.
- `OAUTH_GOOGLE_CLIENT_ID` & `OAUTH_GOOGLE_CLIENT_SECRET`: Optional Google OAuth2 SSO.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`: Optional Email alert delivery.
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`: Optional SMS alert delivery.
- `GPS_HARDWARE_API_KEY`: Optional hardware telematics authentication.

## 4. Background Workers (Celery + Redis)
See [CELERY_BACKGROUND_WORKERS.md](./CELERY_BACKGROUND_WORKERS.md) for instructions on starting and monitoring Redis, Celery Worker (`--pool=solo` on Windows), and Celery Beat.

## 5. Cloud Deployment (AWS ECS/EKS or Azure AKS)
Kubernetes manifests are provided at `k8s/fleetflow-deployment.yaml`, with CI/CD automation in `.github/workflows/ci-cd.yml`.
