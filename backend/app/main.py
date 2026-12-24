"""FastAPI Application Entrypoint for FleetFlow."""

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.database import Base, SessionLocal, engine
from app.core.logging_config import logger
from app.db.seed import seed_database


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing FleetFlow backend services...")
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    logger.info("FleetFlow database & seed verification complete.")
    yield
    logger.info("Shutting down FleetFlow backend services.")


app = FastAPI(
    title="FleetFlow API",
    description="Intelligent Fleet Management & India Logistics Tracking Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list + ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.API_V1_PREFIX)


@app.get("/")
def root():
    return {
        "name": settings.APP_NAME,
        "status": "running",
        "docs": "/docs",
        "api_prefix": settings.API_V1_PREFIX,
        "region_scope": "India Only",
    }
