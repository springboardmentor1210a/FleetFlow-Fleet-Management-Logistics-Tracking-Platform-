# Milestone 1 Requirements Traceability

| Milestone 1 task | Deliverable in this package | Status |
|---|---|---|
| (i) Define objectives and logistics workflows | README and architecture/workflow document | Documented |
| (ii) Design architecture and database schema | Architecture/workflow document, SQLAlchemy models, initial ER schema | Designed |
| (iii) Create UI wireframes and operational workflow planning | Login, Dashboard, Vehicles UI and workflow notes | Implemented for M1 pages |
| (iv) Setup React frontend and FastAPI backend | `frontend/` and `backend/` | Implemented |
| (v) JWT authentication and RBAC | Login, JWT token, current-user dependency and role guards | Implemented |
| (vi) Build fleet monitoring dashboard | Dashboard summary API and React dashboard | Implemented |
| (vii) Develop vehicle registration workflows | Vehicle CRUD API and React form/table | Implemented |
| (viii) Configure PostgreSQL integration | SQLAlchemy PostgreSQL connection and Docker database | Implemented |
| (ix) Setup Alembic migrations | Initial migration `0001_initial_schema.py` | Implemented |
| (x) Develop vehicle maintenance scheduling | Maintenance schedule API, migration, and workflow UI | Implemented |
| (xi) Build shipment driver assignment | Dispatch Assignments page using shipment assignment API | Implemented |

## Outcome mapping

| Specified outcome | Evidence |
|---|---|
| Understand logistics and fleet workflows | Workflow documentation |
| Learn architecture and database design | Architecture notes, models and migration |
| Build frontend/backend initialization | React/Vite and FastAPI application |
| Working authentication and fleet monitoring | JWT login, RBAC, dashboard API and vehicle data |
| (i) Maintenance and driver management | Maintenance CRUD/status workflows, driver account CRUD/activation, and date-based driver attendance |
| (ii) Logistics analytics and reporting | Filtered operational reports, maintenance reports, fuel analytics and CSV exports |
| (iii) Operational monitoring and fleet optimization | Live dashboard, GPS tracking, ETA/overdue alerts, route optimization and performance ranking |
| (iv) End-to-end logistics workflows | Vehicle, driver attendance, shipment, tracking, maintenance, reporting and Celery background-job integration |

## Not included in Milestone 1 completion claims

Live GPS hardware/API integration, notification delivery, Docker cloud deployment and advanced tracking services are later-stage capabilities in the project specification. The package provides the Docker Compose setup for local containerized startup, but it has not been deployed to AWS/Azure.
