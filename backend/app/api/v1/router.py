"""API v1 Router Registry."""

from fastapi import APIRouter
from app.api.v1 import (
    analytics,
    auth,
    drivers,
    fleet,
    intelligence,
    maintenance,
    notifications,
    reports,
    routes,
    shipments,
    system,
    tasks,
    tracking,
    users,
    voice_assistant,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(fleet.router)
api_router.include_router(drivers.router)
api_router.include_router(shipments.router)
api_router.include_router(routes.router)
api_router.include_router(maintenance.router)
api_router.include_router(analytics.router)
api_router.include_router(notifications.router)
api_router.include_router(reports.router)
api_router.include_router(tracking.router)
api_router.include_router(intelligence.router)
api_router.include_router(tasks.router)
api_router.include_router(voice_assistant.router)
api_router.include_router(system.router)
