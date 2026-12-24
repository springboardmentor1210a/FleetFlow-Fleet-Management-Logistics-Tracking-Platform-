<div align="center">

<!-- Animated Lavender-Violet Hero Banner -->
<img src="https://capsule-render.vercel.app/api?type=waving&color=0:251044,35:5424A8,75:8547E8,100:D5BCFF&height=220&section=header&text=FleetFlow&fontSize=62&fontColor=FFFFFF&animation=fadeIn&fontAlignY=38&desc=Intelligent%20Fleet%20Management%20%26%20India%20Logistics%20Tracking%20Platform&descAlignY=62&descSize=17" width="100%" alt="FleetFlow Hero Banner" />

<!-- Animated Typing Tagline -->
<a href="https://intelligent-fleet-management-logist.vercel.app/">
  <img src="https://readme-typing-svg.demolab.com?font=Plus+Jakarta+Sans&weight=700&size=20&pause=1100&color=8547E8&center=true&vCenter=true&width=720&lines=Track+%E2%80%A2+Optimize+%E2%80%A2+Deliver+Across+22%2B+Indian+Hubs;Real-Time+WebSocket+GPS+%26+Traffic-Aware+Route+Optimization;Explainable+AI+Predictive+Maintenance+%26+Delay+Risk+Insights;Built+with+React%2C+Tailwind+CSS%2C+FastAPI%2C+PostgreSQL+%26+Docker" alt="FleetFlow Typing Subtitle" />
</a>

<br/>

<!-- Status & Tech Badges -->
<p>
  <a href="https://intelligent-fleet-management-logist.vercel.app/">
    <img src="https://img.shields.io/badge/Live%20App-Vercel-8547E8?style=for-the-badge&logo=vercel&logoColor=white" alt="Live App on Vercel" />
  </a>
  <a href="https://intelligent-fleet-management-logistics.onrender.com/docs">
    <img src="https://img.shields.io/badge/Live%20API%20Docs-Render-5424A8?style=for-the-badge&logo=render&logoColor=white" alt="Live API on Render" />
  </a>
  <a href="https://intelligent-fleet-management-logistics.onrender.com/api/v1/system/health">
    <img src="https://img.shields.io/badge/API%20Health-Online-10B981?style=for-the-badge&logo=fastapi&logoColor=white" alt="API Health" />
  </a>
  <img src="https://img.shields.io/badge/Region%20Scope-India%20Only-A879F5?style=for-the-badge&logo=googlemaps&logoColor=white" alt="India Only Scope" />
</p>

<p>
  <img src="https://img.shields.io/badge/React-18.3-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React" />
  <img src="https://img.shields.io/badge/Tailwind%20CSS-3.4-38BDF8?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/FastAPI-0.115+-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/Redis%20%2B%20Celery-Task%20Queue-DC382D?style=flat-square&logo=redis&logoColor=white" alt="Redis and Celery" />
  <img src="https://img.shields.io/badge/Docker%20%26%20K8s-Ready-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker" />
</p>

<!-- Quick Navigation Links -->
<p>
  <a href="https://intelligent-fleet-management-logist.vercel.app/"><strong>Live Demo</strong></a> &bull;
  <a href="https://intelligent-fleet-management-logistics.onrender.com/docs"><strong>Swagger API</strong></a> &bull;
  <a href="#-system-architecture"><strong>Architecture</strong></a> &bull;
  <a href="#-all-10-project-modules"><strong>10 Modules</strong></a> &bull;
  <a href="#-installation--local-setup"><strong>Quick Start</strong></a> &bull;
  <a href="#-demo-credentials"><strong>Demo Accounts</strong></a>
</p>

<br/>

<img src="frontend/public/assets/hero-3d-landing.jpg" width="88%" alt="FleetFlow 3D Futuristic Logistics Visual" />
<br/>
<sub><em>FleetFlow 3D SaaS Hero Visual &mdash; Designed around a pale-lavender &amp; rich-violet visual identity (#F5F0FF, #E9DCFF, #8547E8, #5424A8, #251044)</em></sub>

</div>

---

PROJECT LINK : https://intelligent-fleet-management-logist.vercel.app


## 📖 Project Introduction & Overview

**FleetFlow** is an enterprise-inspired, full-stack **Intelligent Fleet Management & India Logistics Tracking Platform** developed as an Infosys Internship project. It centralizes vehicle fleet monitoring, real-time shipment tracking, traffic-aware Indian National Highway route optimization, predictive vehicle maintenance, driver attendance & safety management, multi-channel notifications, and PDF/Excel operational reporting inside a cohesive **Light-Lavender SaaS interface**.

- **Frontend**: React 18, Vite, Tailwind CSS, Framer Motion, Recharts, Leaflet (OpenStreetMap), Axios — deployed on **Vercel**.
- **Backend**: Python, FastAPI, SQLAlchemy 2.0, Alembic, Pydantic, PyJWT + bcrypt, ReportLab, OpenPyXL — deployed on **Render**.
- **Data & Async Layer**: PostgreSQL (primary relational DB with SQLite zero-config local dev fallback), Redis + Celery (caching & scheduled maintenance/telemetry jobs with in-memory fallback), MongoDB (telemetry & audit document store with relational fallback), and WebSockets (`/ws/live`, `/ws/alerts`).

---

## 🎯 Problem Statement & Solution

| Challenge in Traditional Logistics | How FleetFlow Solves It |
| :--- | :--- |
| **Fragmented Visibility** across spreadsheets, phone calls, and isolated GPS portals | Unified command center combining **Fleet**, **Shipments**, **Drivers**, **Maintenance**, and **Live India Map** in one platform |
| **Inefficient Highway Routing** & unpredictable urban congestion delays | Multi-strategy India corridor solver (**Shortest**, **Fastest**, **Traffic Avoidance**, **Fuel-Efficient**) with dynamic recalculation |
| **Reactive Breakdowns** due to missed oil, tire, engine, or brake intervals | Scheduled maintenance ticketing across **5 service categories** + **Explainable AI** wear-risk alerts and Celery reminder scans |
| **Opaque Telemetry & Fake Metrics** in generic prototypes | Strict **India-only geofence** (`6.5°N–37.5°N`, `68.0°E–97.5°E`) and explicit `SIMULATED_DEMO` vs `HARDWARE_GPS_API` tagging |
| **Manual Compliance Reporting** | One-click server-side **PDF** (ReportLab) and **Excel (`.xlsx`)** (OpenPyXL) report generation across 5 operational datasets |

---

## ✨ Key Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🗺️ India-Only Live GPS &amp; Geofencing</h3>
      <p>Interactive Leaflet OpenStreetMap &amp; Vector Corridor viewer strictly bounded to India across 22 hubs (Chennai, Erode, Coimbatore, Bengaluru, Kochi, Hyderabad, Mumbai, Pune, Delhi, Kolkata, and more) with WebSocket telemetry streaming.</p>
    </td>
    <td width="50%" valign="top">
      <h3>🧭 4-Strategy Route Optimization</h3>
      <p>Dijkstra corridor solver across Indian National Highways (NH-44, NH-48, NH-544, NH-16, NH-65) comparing <strong>Shortest</strong>, <strong>Fastest</strong>, <strong>Traffic Avoidance</strong>, and <strong>Fuel-Efficient</strong> routes with distance, fuel (L / INR), and ETA.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🧠 Explainable AI Operational Insights</h3>
      <p>Transparent heuristic models for <strong>Predictive Vehicle Maintenance</strong>, <strong>Delivery Delay Risk</strong>, <strong>Fuel Efficiency Drift</strong>, and <strong>Smart Dispatch Recommendations</strong>—every score includes plain-English factor breakdowns.</p>
    </td>
    <td width="50%" valign="top">
      <h3>📊 Dedicated Role Analytics &amp; Exports</h3>
      <p>Separate <strong>Fleet</strong>, <strong>Logistics</strong>, and <strong>Admin</strong> analytics dashboards paired with real server-side <strong>PDF</strong> and <strong>Excel</strong> exports for utilization, fuel, drivers, deliveries, and maintenance.</p>
    </td>
  </tr>
</table>

---

## 🧩 All 10 Project Modules

| # | Module | Core Capabilities | Backend Router | Frontend Page |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **User Management** | JWT & OAuth2 auth, 4-role RBAC, user directory, profile, notification preferences, password change | [`auth.py`](backend/app/api/v1/auth.py), [`users.py`](backend/app/api/v1/users.py) | [`UsersPage.jsx`](frontend/src/pages/UsersPage.jsx), [`SettingsPage.jsx`](frontend/src/pages/SettingsPage.jsx) |
| **2** | **Fleet Management** | Vehicle registration, availability monitoring, driver assignment, trip scheduling, fuel refill logs | [`fleet.py`](backend/app/api/v1/fleet.py) | [`FleetPage.jsx`](frontend/src/pages/FleetPage.jsx) |
| **3** | **Shipment Tracking** | Booking, vehicle/driver dispatch, 6 delivery statuses, ETA tracking, checkpoint timeline events | [`shipments.py`](backend/app/api/v1/shipments.py) | [`ShipmentsPage.jsx`](frontend/src/pages/ShipmentsPage.jsx) |
| **4** | **Route Optimization** | India city graph, 4 route strategies, traffic slider, dynamic shipment route recalculation, saved plans | [`routes.py`](backend/app/api/v1/routes.py) | [`RouteOptimizationPage.jsx`](frontend/src/pages/RouteOptimizationPage.jsx) |
| **5** | **Vehicle Maintenance** | Scheduling across 5 categories, service history, inspection tracking, composite vehicle health reports | [`maintenance.py`](backend/app/api/v1/maintenance.py) | [`MaintenancePage.jsx`](frontend/src/pages/MaintenancePage.jsx) |
| **6** | **Driver Management** | Driver registration, HMV/LMV license tracking, check-in/out/break logs, safety & on-time metrics | [`drivers.py`](backend/app/api/v1/drivers.py) | [`DriversPage.jsx`](frontend/src/pages/DriversPage.jsx) |
| **7** | **Analytics Dashboard** | Separate **Fleet Dashboard**, **Logistics Dashboard**, and **Admin Dashboard** + infrastructure health | [`analytics.py`](backend/app/api/v1/analytics.py) | [`DashboardPage.jsx`](frontend/src/pages/DashboardPage.jsx), [`AnalyticsPage.jsx`](frontend/src/pages/AnalyticsPage.jsx) |
| **8** | **Notification System** | WebSocket Push, Email (SMTP), and SMS (Twilio) alerting with honest delivery status & unread counts | [`notifications.py`](backend/app/api/v1/notifications.py) | [`NotificationsPage.jsx`](frontend/src/pages/NotificationsPage.jsx) |
| **9** | **Reports & Export** | Live tabular previews + binary **PDF** (ReportLab) & **Excel `.xlsx`** (OpenPyXL) downloads | [`reports.py`](backend/app/api/v1/reports.py) | [`ReportsPage.jsx`](frontend/src/pages/ReportsPage.jsx) |
| **10** | **Integration, AI & Ops** | Explainable AI insights, live WebSocket GPS tracking, health monitoring, E2E pytest & CI/CD | [`intelligence.py`](backend/app/api/v1/intelligence.py), [`tracking.py`](backend/app/api/v1/tracking.py), [`system.py`](backend/app/api/v1/system.py) | [`IntelligencePage.jsx`](frontend/src/pages/IntelligencePage.jsx), [`LiveTrackingPage.jsx`](frontend/src/pages/LiveTrackingPage.jsx) |

<details>
<summary><strong>Explore Module Details (Statuses, Categories &amp; Supported Cities)</strong></summary>

- **Shipment Statuses**: `Created` &bull; `Assigned` &bull; `In Transit` &bull; `Delayed` &bull; `Delivered` &bull; `Cancelled`
- **Route Strategies**: `Shortest Route` &bull; `Fastest Route` &bull; `Traffic Avoidance` &bull; `Fuel-Efficient Route`
- **Maintenance Categories**: `Oil Change` &bull; `Tire Replacement` &bull; `Engine Service` &bull; `Brake Service` &bull; `General Inspection`
- **Supported Report Exports**: `fleet_utilization` &bull; `fuel_consumption` &bull; `driver_performance` &bull; `delivery_performance` &bull; `maintenance`
- **Pre-Configured Indian Hubs**: Chennai, Erode, Coimbatore, Madurai, Salem, Hosur (Tamil Nadu); Kochi, Thiruvananthapuram (Kerala); Bengaluru, Mysuru, Hubballi (Karnataka); Visakhapatnam, Vijayawada, Tirupati (Andhra Pradesh); Hyderabad (Telangana); Mumbai, Pune, Nagpur (Maharashtra); Delhi; Ahmedabad (Gujarat); Jaipur (Rajasthan); Kolkata (West Bengal).

</details>

---

## 🛠️ Technology Stack

<div align="center">
  <img src="https://skillicons.dev/icons?i=react,vite,tailwind,py,fastapi,postgres,redis,mongodb,docker,kubernetes,githubactions" alt="FleetFlow Tech Stack" />
</div>

<br/>

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend** | React 18, JavaScript, Vite 7, Tailwind CSS 3.4, Framer Motion, React Router v6, Axios, Recharts, Leaflet & React-Leaflet, Lucide React |
| **Backend** | Python 3, FastAPI, Uvicorn, SQLAlchemy 2.0, Alembic, Pydantic v2, PyJWT, bcrypt, WebSockets |
| **Databases & Cache** | PostgreSQL (`psycopg2-binary` / `asyncpg`) primary operational DB (SQLite local fallback), MongoDB (`pymongo`) telemetry/audit store, Redis cache & message broker |
| **Background Jobs** | Celery + Celery Beat (scheduled maintenance scans & simulated telemetry steps, with in-process fallback) |
| **Reporting & Analytics** | ReportLab (PDF export), OpenPyXL (Excel `.xlsx` export), Pandas, NumPy, Scikit-learn |
| **Testing & DevOps** | Pytest, HTTPX, Docker & Docker Compose, Nginx, Kubernetes manifests, GitHub Actions CI/CD, Vercel & Render |

---

## 🏗️ System Architecture

```mermaid
flowchart TB
    User["User Browser (Admin / Fleet Manager / Dispatcher / Driver)"]
    UI["React + Tailwind + Framer Motion + Leaflet UI (Vercel)"]
    API["FastAPI Backend + RBAC + WebSocket Manager (Render / Uvicorn)"]

    subgraph Services["Core Domain & Intelligence Services"]
        Geo["India Geo-Fence & 22 Hubs"]
        Opt["4-Strategy Route Optimizer"]
        AI["Explainable AI Engine"]
        Rep["ReportLab PDF & OpenPyXL Excel"]
        Notif["Push / SMTP / SMS Notifier"]
    end

    subgraph Data["Persistence, Cache & Async Workers"]
        PG["PostgreSQL + Alembic (SQLite local fallback)"]
        RD["Redis Cache + Celery Worker/Beat"]
        MG["MongoDB Telemetry & Audit Store"]
    end

    User --> UI
    UI <-->|"REST (HTTPS / JWT) & WebSockets (WSS)"| API
    API --> Services
    API --> PG
    API --> RD
    API --> MG
```

---

## 🖼️ Platform Visuals & Live UI Showcase

FleetFlow uses custom 3D lavender-and-violet visual assets stored in `frontend/public/assets/` alongside interactive Leaflet maps, Recharts analytics, and Framer Motion transitions.

<table>
  <tr>
    <td align="center" width="50%">
      <img src="frontend/public/assets/banner-3d-truck.jpg" alt="Dashboard Welcome Banner Visual" width="100%" />
      <br/>
      <strong>Overview Dashboard Hero Banner</strong><br/>
      <sub>Rendered inside <a href="https://intelligent-fleet-management-logist.vercel.app/dashboard">/dashboard</a> with live KPI sparklines, Fleet Overview chart &amp; India map</sub>
    </td>
    <td align="center" width="50%">
      <img src="frontend/public/assets/login-3d-pin.jpg" alt="Split-Screen Authentication 3D Pin" width="100%" />
      <br/>
      <strong>Split-Screen JWT &amp; OAuth2 Auth</strong><br/>
      <sub>Rendered inside <a href="https://intelligent-fleet-management-logist.vercel.app/login">/login</a> and <code>/register</code> with role quick sign-in &amp; visibility toggle</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="frontend/public/assets/road-3d-pin.jpg" alt="Fleet Corridor 3D Illustration" width="100%" />
      <br/>
      <strong>Fleet Corridor &amp; Sidebar Visual</strong><br/>
      <sub>Featured in the floating lavender sidebar and Fleet Overview card alongside <code>7D / 30D / 90D</code> metrics</sub>
    </td>
    <td align="center" width="50%">
      <img src="frontend/public/assets/drone-3d-parcel.jpg" alt="3D Delivery Drone Visual" width="100%" />
      <br/>
      <strong>AI Operational Intelligence Card</strong><br/>
      <sub>Links directly to <a href="https://intelligent-fleet-management-logist.vercel.app/intelligence">/intelligence</a> for maintenance, delay &amp; fuel insights</sub>
    </td>
  </tr>
</table>

---

## 🔄 Shipment Tracking Workflow

```mermaid
stateDiagram-v2
    [*] --> Created: Book Shipment (India Hubs Validated)
    Created --> Assigned: Assign Vehicle & Driver
    Assigned --> In_Transit: Dispatch Trip / Telemetry Active
    In_Transit --> Delayed: Traffic Congestion / Delay Flagged (+ETA Shift)
    Delayed --> In_Transit: Route Recalculated (Traffic Avoidance)
    In_Transit --> Delivered: POD Completed (100% Progress)
    Created --> Cancelled: Consignor Cancelled
    Assigned --> Cancelled: Dispatch Cancelled
    Delivered --> [*]
    Cancelled --> [*]
```

Every status transition appends an immutable entry in `shipment_events` with location city, state, coordinates, and timestamp, and dispatches a live WebSocket notification.

---

## 🛰️ GPS Tracking, Route Optimization & ETA

1. **Strict India Geographical Validation** ([`india_geo.py`](backend/app/services/india_geo.py)):
   - Every vehicle location, shipment pickup/delivery point, and GPS telemetry ping is validated against India's bounding box (`lat: 6.5° to 37.5°`, `lng: 68.0° to 97.5°`). Coordinates outside India return HTTP `422 Unprocessable Entity`.
2. **Data Source Transparency** ([`tracking.py`](backend/app/api/v1/tracking.py), [`telemetry_sim.py`](backend/app/services/telemetry_sim.py)):
   - Every vehicle explicitly tracks `telemetry_source`:
     - `SIMULATED_DEMO`: Deterministic corridor simulation triggered via `POST /api/v1/tracking/simulate-step` or the UI **Step Telemetry / Auto-Play Demo** controls.
     - `HARDWARE_GPS_API`: Real device telemetry ingested via `POST /api/v1/tracking/gps-ingest`.
3. **Traffic-Aware Route Optimization & ETA** ([`route_optimizer.py`](backend/app/services/route_optimizer.py)):
   - Uses a weighted Dijkstra graph over Indian National Highway segments (`NH-44`, `NH-48`, `NH-544`, `NH-16`, `NH-65`, `NH-19`, etc.) with congestion indices and fuel burn factors (and supports optional `GOOGLE_MAPS_API_KEY` enrichment on the backend).
   - Evaluates all 4 strategies (`Shortest Route`, `Fastest Route`, `Traffic Avoidance`, `Fuel-Efficient Route`) and estimates distance (km), duration (min), fuel consumption (L), and fuel cost (INR).

---

## 💻 Installation & Local Setup

### Prerequisites
- **Python 3.11+**
- **Node.js 20+** and **npm**
- *(Optional for containerized stack)* **Docker & Docker Compose**

### Option 1: Zero-Config Local Development (SQLite + In-Memory Fallback)

#### 1. Clone the repository
```bash
git clone https://github.com/madhumitha19022-spec/Intelligent-Fleet-Management-Logistics-Tracking-Platform.git
cd Intelligent-Fleet-Management-Logistics-Tracking-Platform
```

#### 2. Start the FastAPI Backend
```bash
cd backend
pip install -r requirements.txt
cp .env.example .env
python -m alembic upgrade head
python -m uvicorn app.main:app --reload --port 8000
```
- Backend API & Swagger Docs: `http://127.0.0.1:8000/docs`
- On first startup, `seed_database` automatically populates 4 demo users, 7 Indian drivers, 8 vehicles, active trips, 9 shipments across all 6 statuses, maintenance tickets, fuel logs, and alerts.

#### 3. Start the React Frontend (in a new terminal)
```bash
cd frontend
npm install
npm run dev
```
- Open `http://localhost:5173/` (Vite automatically proxies `/api` and WebSockets to `http://127.0.0.1:8000`).

### Option 2: Full Stack with Docker Compose (PostgreSQL + Redis + Celery + MongoDB)
```bash
docker compose up --build -d
```
- Frontend (Nginx): `http://localhost`
- Backend API: `http://localhost:8000/docs`

---

## ⚙️ Environment Configuration

### Backend (`backend/.env`, template in [`backend/.env.example`](backend/.env.example))

| Variable | Default / Example | Purpose |
| :--- | :--- | :--- |
| `APP_ENV` | `development` / `production` | Runtime environment mode |
| `DATABASE_URL` | `sqlite:///./fleetflow.db` or `postgresql+psycopg2://...` | Primary DB (`postgres://` URLs are auto-normalized for SQLAlchemy) |
| `JWT_SECRET_KEY` | Strong random secret | Signs JWT access & refresh tokens |
| `CORS_ORIGINS` | `http://localhost:5173` or `*` | Allowed frontend origins |
| `REDIS_URL` / `CELERY_BROKER_URL` | `redis://localhost:6379/0` | Optional Redis cache & Celery task broker |
| `MONGODB_URL` | `mongodb://localhost:27017` | Optional MongoDB telemetry & audit store |
| `GOOGLE_MAPS_API_KEY` | *(optional)* | Server-side Google Maps enrichment (never exposed to frontend) |
| `OAUTH_GOOGLE_CLIENT_ID` / `SECRET` | *(optional)* | Google OAuth2 SSO configuration |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD` | *(optional)* | Email notification delivery |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | *(optional)* | SMS notification delivery |

### Frontend (`frontend/.env` or Vercel Environment Variables)

| Variable | Example | Purpose |
| :--- | :--- | :--- |
| `VITE_API_URL` | `https://intelligent-fleet-management-logistics.onrender.com/api/v1` | Backend API base URL (automatically normalizes missing `/api/v1` and derives `wss://` WebSocket URLs) |

---

## 📡 API & Backend Overview

Base prefix: `/api/v1` — Interactive OpenAPI documentation: [`/docs`](https://intelligent-fleet-management-logistics.onrender.com/docs) (full reference in [`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md)).

| Endpoint Group | Key Endpoints |
| :--- | :--- |
| **Auth & Users** | `POST /auth/register`, `POST /auth/login`, `POST /auth/token`, `POST /auth/oauth2/sso-callback`, `GET /auth/me`, `PUT /auth/profile`, `POST /auth/change-password`, `GET /users`, `PATCH /users/{id}` |
| **Fleet & Trips** | `GET /fleet/vehicles`, `POST /fleet/vehicles`, `POST /fleet/vehicles/{id}/assign-driver`, `GET/POST /fleet/trips`, `GET/POST /fleet/fuel-logs` |
| **Shipments** | `GET /shipments`, `POST /shipments`, `POST /shipments/{id}/assign`, `PATCH /shipments/{id}/status` |
| **Routes** | `GET /routes/india-cities`, `POST /routes/optimize`, `POST /routes/recalculate/{shipment_id}`, `GET /routes/plans` |
| **Maintenance & Drivers** | `GET/POST /maintenance`, `PATCH /maintenance/{id}`, `GET /maintenance/health-reports`, `POST /maintenance/scan-reminders`, `GET/POST /drivers`, `POST /drivers/{id}/attendance`, `GET /drivers/{id}/activity` |
| **Analytics, AI & Reports** | `GET /analytics/fleet-dashboard`, `GET /analytics/logistics-dashboard`, `GET /analytics/admin-dashboard`, `GET /intelligence/overview`, `GET /reports/preview/{type}`, `GET /reports/export/{type}/pdf`, `GET /reports/export/{type}/excel` |
| **Live Tracking & System** | `GET /tracking/live`, `POST /tracking/gps-ingest`, `POST /tracking/simulate-step`, `WS /tracking/ws/live`, `WS /tracking/ws/alerts`, `GET /system/health` |

---

## 🔐 Security & Role-Based Access Control (RBAC)

- **Authentication**: bcrypt password hashing, JWT access/refresh tokens (`HS256`), OAuth2 password bearer (`OAuth2PasswordBearer`) + OAuth2 SSO callback flow, and protected frontend routes (`ProtectedRoute`).
- **4-Role Permissions**:

| Capability | Administrator | Fleet Manager | Dispatcher | Driver |
| :--- | :---: | :---: | :---: | :---: |
| User & Role Management | Full | Read | &mdash; | Self Profile |
| Vehicle Registration & Edit | Full | Full | Read | Assigned Read |
| Trip & Shipment Assignment | Full | Full | Full | View Assigned |
| Shipment Status Updates | Full | Full | Full | Update Assigned |
| Route Optimization | Full | Full | Full | View Route |
| Maintenance Scheduling | Full | Full | Read | Report / View |
| Analytics & Reports Export | Full | Fleet & Fuel | Logistics | Self Metrics |

### 🔑 Demo Credentials

| Role | Email | Password |
| :--- | :--- | :--- |
| **Administrator** | `admin@fleetflow.in` | `Admin@123` |
| **Fleet Manager** | `manager@fleetflow.in` | `Manager@123` |
| **Dispatcher** | `dispatcher@fleetflow.in` | `Dispatch@123` |
| **Driver** | `driver@fleetflow.in` | `Driver@123` |

---

## ☁️ Deployment & Live Links

- **Live Frontend (Vercel)**: https://intelligent-fleet-management-logist.vercel.app/
- **Live Backend API (Render)**: https://intelligent-fleet-management-logistics.onrender.com/docs
- **Health Check**: https://intelligent-fleet-management-logistics.onrender.com/api/v1/system/health

Infrastructure & CI/CD files included in this repository:
- **Vercel SPA Config**: [`frontend/vercel.json`](frontend/vercel.json)
- **Render Blueprint**: [`render.yaml`](render.yaml)
- **Docker Compose**: [`docker-compose.yml`](docker-compose.yml), [`backend/Dockerfile`](backend/Dockerfile), [`deploy/frontend/Dockerfile`](deploy/frontend/Dockerfile)
- **Kubernetes**: [`k8s/fleetflow-deployment.yaml`](k8s/fleetflow-deployment.yaml)
- **GitHub Actions CI/CD**: [`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml) (runs Alembic migration check, `pytest -v`, `npm run build`, and Docker image verification)
- **Deployment Guide**: [`docs/DEPLOYMENT_GUIDE.md`](docs/DEPLOYMENT_GUIDE.md)

*(Tip: On Render's Free tier, web services spin down after 15 minutes of inactivity. Configure an UptimeRobot monitor pinging `/api/v1/system/health` every 10 minutes or upgrade to Render Starter for zero cold-start 24/7 responsiveness.)*

---

## 🗓️ Project Milestones & Verification

All 4 Infosys Internship Milestones are tracked in [`docs/MILESTONE_CHECKLIST.md`](docs/MILESTONE_CHECKLIST.md):

| Milestone | Scope | Status |
| :--- | :--- | :--- |
| **Milestone 1 (Week 1–2)** | Architecture, DB schema, React + FastAPI setup, JWT/RBAC auth, Fleet & Vehicle registration, PostgreSQL + Alembic | ✅ Completed |
| **Milestone 2 (Week 3–4)** | Shipment tracking, India-only map & GPS, 4-strategy route optimization, traffic planning, WebSocket tracking, ETA | ✅ Completed |
| **Milestone 3 (Week 5–6)** | Maintenance scheduling & alerts, driver attendance & assignments, Fleet/Logistics/Admin dashboards, Celery tasks, AI insights | ✅ Completed |
| **Milestone 4 (Week 7–8)** | End-to-end `pytest` suite (`6/6` tests passing), production Vite build, Vercel + Render live deployment, Docker/K8s & documentation | ✅ Completed |

### Additional Project Documentation
- [System Architecture](docs/ARCHITECTURE.md)
- [Database Schema (12 Relational Tables)](docs/DATABASE_SCHEMA.md)
- [REST & WebSocket API Reference](docs/API_DOCUMENTATION.md)
- [Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
- [Celery Background Workers & Redis Guide](docs/CELERY_BACKGROUND_WORKERS.md)
- [Milestone Completion Checklist](docs/MILESTONE_CHECKLIST.md)
- [Presentation Outline](docs/PRESENTATION_OUTLINE.md)

---

## 🚀 Future Enhancements

- Connect certified **AIS-140 hardware GPS telematics** streams directly into `POST /api/v1/tracking/gps-ingest` with `GPS_HARDWARE_API_KEY`.
- Activate live **Google Maps Directions Traffic**, **SMTP**, and **Twilio SMS** credentials in production environment variables.
- Introduce route-level `React.lazy()` code-splitting in the frontend to reduce the initial JS chunk size.
- Add automated database backup snapshots and Prometheus/Grafana metrics exporting for Kubernetes clusters.

---

## 👩‍💻 Contributors & Acknowledgements

- **Developed by**: **Madhumitha A** ([`madhumitha19022-spec`](https://github.com/madhumitha19022-spec))
- **Program**: Infosys Internship Project — *FleetFlow: Intelligent Fleet Management & Logistics Tracking Platform*

---

<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:D5BCFF,35:8547E8,75:5424A8,100:251044&height=120&section=footer" width="100%" alt="FleetFlow Footer Wave" />

**FleetFlow** &mdash; *Move Smarter. Deliver Better.*

</div>
