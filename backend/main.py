from fastapi.middleware.cors import CORSMiddleware
from fastapi import FastAPI

from app.core.database import Base, engine

from app.models.user import User
from app.models.vehicle import Vehicle
from app.models.assignment import Assignment
from app.models.password_reset_token import PasswordResetToken
from app.models.maintenance import Maintenance
from app.models.shipment import Shipment
from app.models.notification import Notification
from app.models.fuel import FuelRecord
from app.models.attendance import Attendance

from app.routers.auth import router as auth_router
from app.routers.users import router as users_router
from app.routers.vehicles import router as vehicles_router
from app.routers.drivers import router as drivers_router
from app.routers.assignments import router as assignments_router
from app.routers.maintenance import router as maintenance_router
from app.routers.maintenance_reports import router as maintenance_reports_router
from app.routers.reports import router as reports_router
from app.routers.shipments import router as shipment_router
from app.routers.locations import router as locations_router
from app.routers.routing import router as routing_router
from app.routers.tracking import router as tracking_router
from app.routers.notifications import router as notifications_router
from app.routers.fuel import router as fuel_router
from app.routers.attendance import router as attendance_router

# Operational Analytics
from app.routers.analytics import router as analytics_router
from app.routers.fuel_analytics import router as fuel_analytics_router

# Background Jobs
from app.routers.background_jobs import router as background_jobs_router


app = FastAPI(title="FleetFlow API")


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://fleetflow-fleet-management-logistics-o72t.onrender.com",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(users_router)
app.include_router(vehicles_router)
app.include_router(drivers_router)
app.include_router(assignments_router)
app.include_router(maintenance_router)
app.include_router(maintenance_reports_router)
app.include_router(reports_router)
app.include_router(shipment_router)
app.include_router(locations_router)
app.include_router(routing_router)
app.include_router(tracking_router)
app.include_router(notifications_router)
app.include_router(fuel_router)
app.include_router(attendance_router)

# Register Operational Analytics
app.include_router(analytics_router)
app.include_router(fuel_analytics_router)

# Register Background Jobs
app.include_router(background_jobs_router)


@app.get("/")
def home():
    return {
        "message": "Welcome to FleetFlow Backend",
        "status": "Running"
    }


@app.get("/health")
def health_check():
    return {
        "status": "Backend is working"
    }