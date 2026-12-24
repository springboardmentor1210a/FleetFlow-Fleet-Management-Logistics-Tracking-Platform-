"""Central ORM model exports for SQLAlchemy and Alembic metadata."""

from app.core.database import Base
from app.models.user import User
from app.models.driver import Driver, DriverAttendanceLog
from app.models.fleet import Vehicle, Trip, FuelLog, GPSTelemetryLog
from app.models.shipment import Shipment, ShipmentEvent, RoutePlan
from app.models.maintenance import MaintenanceRecord
from app.models.notification import Notification

__all__ = [
    "Base",
    "User",
    "Driver",
    "DriverAttendanceLog",
    "Vehicle",
    "Trip",
    "FuelLog",
    "GPSTelemetryLog",
    "Shipment",
    "ShipmentEvent",
    "RoutePlan",
    "MaintenanceRecord",
    "Notification",
]
