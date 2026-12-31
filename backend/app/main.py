from pathlib import Path
from fastapi.staticfiles import StaticFiles
from fastapi import Depends, FastAPI
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.core.database import get_db
from fastapi.middleware.cors import CORSMiddleware
from app.api.auth import router as auth_router
from app.api.vehicles import router as vehicle_router
from app.api.logistics import router as logistics_router
from app.api.operations import router as operations_router
from app.api.live import router as live_router
from app.core.config import get_settings

app = FastAPI(title='FleetFlow API', version='4.1.0', description='Fleet dispatch, logistics tracking and operations')
app.add_middleware(CORSMiddleware, allow_origins=[s.strip() for s in get_settings().cors_origins.split(',')], allow_methods=['GET', 'POST', 'PATCH', 'DELETE'], allow_headers=['Authorization', 'Content-Type'])
app.include_router(auth_router)
app.include_router(vehicle_router)
app.include_router(logistics_router)
app.include_router(live_router)
app.include_router(operations_router)



@app.get('/api/health')
def health(db: Session = Depends(get_db)):
    db.execute(text('SELECT 1'))
    return {'status': 'healthy', 'service': 'FleetFlow Backend'}


public = Path(__file__).resolve().parents[1] / "public"
if public.is_dir():
    app.mount("/", StaticFiles(directory=public, html=True), name="frontend")
