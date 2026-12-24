"""System Health & Integration Monitoring endpoint."""

from fastapi import APIRouter
from app.core.config import settings
from app.core.database import check_db_health
from app.core.mongo_store import mongo_store
from app.core.redis_cache import cache_manager
from app.tasks.celery_app import get_celery_health
from app.websockets.manager import ws_manager

router = APIRouter(prefix="/system", tags=["System Monitoring"])


@router.get("/health")
def system_health():
    return {
        "service": settings.APP_NAME,
        "environment": settings.APP_ENV,
        "status": "healthy",
        "database": check_db_health(),
        "cache": cache_manager.health(),
        "celery": get_celery_health(),
        "telemetry_store": mongo_store.health(),
        "websockets": ws_manager.stats(),
        "integrations": settings.integrations_status,
    }
