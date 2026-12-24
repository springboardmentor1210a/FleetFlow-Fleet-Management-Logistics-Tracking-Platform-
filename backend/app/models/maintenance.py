"""MaintenanceRecord ORM model."""

from datetime import date, datetime, timezone
from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from app.core.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class MaintenanceRecord(Base):
    __tablename__ = "maintenance_records"

    id = Column(Integer, primary_key=True, index=True)
    maintenance_code = Column(String(32), unique=True, index=True, nullable=False)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id"), index=True, nullable=False)
    category = Column(String(48), nullable=False)  # Oil Change, Tire Replacement, Engine Service, Brake Service, General Inspection
    severity = Column(String(24), default="Routine")  # Routine, Recommended, Urgent, Critical
    status = Column(String(32), default="Scheduled", index=True)  # Scheduled, In Progress, Completed, Overdue, Cancelled
    scheduled_date = Column(Date, nullable=False)
    completed_date = Column(Date, nullable=True)
    odometer_at_service = Column(Float, default=0.0)
    cost_inr = Column(Float, default=0.0)
    service_center = Column(String(140), default="FleetFlow Hub Service Bay, Chennai")
    technician_notes = Column(Text, default="")
    inspection_passed = Column(Boolean, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    vehicle = relationship("Vehicle", back_populates="maintenance_records")
