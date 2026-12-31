"""Serve the built frontend alongside the FleetFlow API on Render."""
from pathlib import Path

from fastapi.staticfiles import StaticFiles

from .main import app

app.mount("/", StaticFiles(directory=Path(__file__).resolve().parent.parent / "web", html=True), name="frontend")
