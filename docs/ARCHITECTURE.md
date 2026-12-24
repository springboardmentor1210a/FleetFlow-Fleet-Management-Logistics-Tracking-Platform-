# FleetFlow — System Architecture & Technical Design

## 1. Platform Overview
**FleetFlow** is an enterprise-grade, India-focused Intelligent Fleet Management & Logistics Tracking Platform built for real-time fleet monitoring, shipment tracking, traffic-aware route optimization, predictive vehicle maintenance, driver management, operational analytics, and multi-channel notifications.

## 2. High-Level Architecture

```
+-----------------------------------------------------------------------------------+
|                       CLIENT LAYER (React.js + Tailwind CSS)                      |
|  Landing Page (3D Hero) | Role Dashboards | India Live Map | Analytics & Reports  |
+---------------------------------------+-------------------------------------------+
                                        | HTTPS (REST) + WSS (Real-Time Telemetry)
+---------------------------------------v-------------------------------------------+
|                         API GATEWAY / REVERSE PROXY (Nginx)                       |
|             Routing | TLS Termination | CORS | Rate Limiting | Static UI          |
+---------------------------------------+-------------------------------------------+
                                        |
+---------------------------------------v-------------------------------------------+
|                         FASTAPI BACKEND APPLICATION LAYER                         |
|  - Auth & RBAC Middleware (JWT + OAuth2: Admin, Fleet Manager, Driver, Dispatcher)|
|  - Module Routers: Users, Fleet, Shipments, Routes, Maintenance, Drivers, Alerts  |
|  - India Geo-Fence Guard (6.5°N–37.5°N, 68.0°E–97.5°E)                            |
|  - Route Optimization Engine (Shortest, Fastest, Traffic Avoidance, Fuel-Efficient|
|  - Explainable AI Engine (Predictive Maintenance, Delay Risk, Fuel Insights)      |
|  - WebSocket Connection Manager (Live GPS & Alert Streaming)                      |
|  - Report Generator (Server-side PDF via ReportLab & Excel via OpenPyXL)          |
+-----------+---------------------------+--------------------------+----------------+
            |                           |                          |
+-----------v-----------+   +-----------v-----------+   +----------v---------------+
|   PRIMARY OPERATIONAL |   |   CACHE & MESSAGE     |   |   SECONDARY TELEMETRY    |
|       DATABASE        |   |        BROKER         |   |      & AUDIT STORE       |
|   PostgreSQL +        |   |   Redis + Celery      |   |   MongoDB (Telemetry     |
|   Alembic Migrations  |   |   Background Workers  |   |   History & System Logs) |
| (SQLite local dev)    |   |   (In-proc fallback)  |   | (SQL fallback if offline)|
+-----------------------+   +-----------------------+   +--------------------------+
```

## 3. Role-Based Access Control (RBAC) Matrix

| Capability | Administrator | Fleet Manager | Dispatcher | Driver |
|---|:---:|:---:|:---:|:---:|
| User & Role Management | Full | Read | - | Self Profile |
| Vehicle Registration & Edit | Full | Full | Read | Assigned Read |
| Trip & Driver Assignment | Full | Full | Full | Assigned Read |
| Shipment Creation & Status | Full | Full | Full | Update Assigned |
| Route Optimization | Full | Full | Full | View Route |
| Maintenance Scheduling | Full | Full | Read | Report Issue |
| Driver Attendance & Logs | Full | Full | Read | Self Check-in |
| Analytics & Reports Export | Full | Fleet & Fuel | Logistics | Self Metrics |
| System Health & Monitoring | Full | - | - | - |

## 4. India-Only Geographical Boundary Policy
- All operational hubs, pickup points, delivery destinations, and GPS telemetry pings are strictly validated within India's bounding box (`lat: 6.5° to 37.5°`, `lng: 68.0° to 97.5°`).
- Major Indian logistics hubs pre-configured across Tamil Nadu (Chennai, Erode, Coimbatore, Madurai), Kerala (Kochi, Thiruvananthapuram), Karnataka (Bengaluru, Mysuru), Andhra Pradesh (Visakhapatnam, Vijayawada), Telangana (Hyderabad), Maharashtra (Mumbai, Pune, Nagpur), Delhi NCR, Gujarat (Ahmedabad), West Bengal (Kolkata), and Rajasthan (Jaipur).
- Telemetry provenance is explicitly tagged on every vehicle record and UI view as either **`SIMULATED_DEMO`** or **`HARDWARE_GPS_API`** to ensure complete transparency.

## 5. External Integrations & Configuration
- **Google Maps API / OSRM** (optional via `GOOGLE_MAPS_API_KEY`): When configured on the backend, enriches route geometry and live traffic; otherwise uses FleetFlow's deterministic Indian National Highway corridor graph & Haversine traffic-weighted solver.
- **SMTP / Twilio** (optional via backend env vars): Dispatches email and SMS notifications when credentials exist; otherwise logs delivery status transparently as `Simulated (Provider not configured)` alongside live in-app WebSocket push notifications.
- **OAuth2 SSO** (configurable via `OAUTH_GOOGLE_CLIENT_ID` / `OAUTH_GITHUB_CLIENT_ID`): Standard OAuth2 authorization config + JWT bearer flow.
