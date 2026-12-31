from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.routers import attendance, auth, dashboard, fuel, jobs, maintenance, notifications, reports, shipments, tracking, users, vehicles

app = FastAPI(
    title="FleetFlow API",
    description="Milestone 1 — Fleet Management & Logistics Tracking Platform",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(attendance.router)
app.include_router(dashboard.router)
app.include_router(vehicles.router)
app.include_router(maintenance.router)
app.include_router(fuel.router)
app.include_router(shipments.router)
app.include_router(tracking.router)
app.include_router(users.router)
app.include_router(jobs.router)
app.include_router(notifications.router)
app.include_router(reports.router)

@app.get("/health", tags=["Health"])
def health():
    return {"status": "healthy", "service": "FleetFlow API"}
