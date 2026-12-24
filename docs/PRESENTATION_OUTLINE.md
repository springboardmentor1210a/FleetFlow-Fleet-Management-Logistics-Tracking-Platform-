# FleetFlow — Final Presentation Outline

1. **Problem Statement & Objectives** — Fragmented manual tracking, idle fleet capacity, unexpected breakdowns, and lack of corridor-level ETA visibility in Indian logistics.
2. **Design System & UX** — Light-lavender SaaS interface, soft 3D animated logistics landing page, responsive dashboards, clear telemetry provenance.
3. **System Architecture & Tech Stack** — React + Tailwind + Leaflet + Recharts frontend; FastAPI + SQLAlchemy + Alembic + PostgreSQL + Redis + Celery + MongoDB + WebSockets backend.
4. **Live India-Only Map & Route Optimization** — Strict India bounding box (`6.5°N–37.5°N`, `68.0°E–97.5°E`) covering 22 Indian hubs (Chennai, Erode, Coimbatore, Bengaluru, Kochi, Hyderabad, Mumbai, Pune, Delhi) and 4 route strategies.
5. **10 Integrated Modules Demo** — Auth & RBAC (4 roles), Fleet, Shipments, Routes, Maintenance, Drivers, 3 Analytics Dashboards, Notifications, PDF/Excel Reports, and Explainable AI Insights.
6. **Testing, CI/CD & Cloud Readiness** — Automated pytest E2E suite, Vite production build, Docker Compose, Kubernetes, and GitHub Actions.
