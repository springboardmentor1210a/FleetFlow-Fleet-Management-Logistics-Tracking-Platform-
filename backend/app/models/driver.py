"""Driver and DriverAttendanceLog ORM models."""

from datetime import date, datetime, timezone
from sqlalchemy import Column, Date, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import relationship
from app.core.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class Driver(Base):
    __tablename__ = "drivers"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=True)
    driver_code = Column(String(32), unique=True, index=True, nullable=False)
    full_name = Column(String(120), nullable=False)
    phone = Column(String(30), nullable=False)
    email = Column(String(180), default="")
    license_number = Column(String(64), unique=True, nullable=False)
    license_type = Column(String(32), default="HMV")
    license_expiry = Column(Date, nullable=False)
    home_city = Column(String(80), default="Chennai")
    home_state = Column(String(80), default="Tamil Nadu")
    status = Column(String(32), default="Available", index=True)  # Available, On Trip, Off Duty, On Leave
    attendance_status = Column(String(32), default="Checked In")  # Checked In, Checked Out, On Break
    last_check_in = Column(DateTime(timezone=True), nullable=True)
    rating = Column(Float, default=4.8)
    on_time_rate = Column(Float, default=96.0)
    total_trips = Column(Integer, default=0)
    total_distance_km = Column(Float, default=0.0)
    safety_score = Column(Float, default=94.0)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    user = relationship("User", back_populates="driver_profile")
    assigned_vehicle = relationship("Vehicle", back_populates="assigned_driver", uselist=False)
    attendance_logs = relationship("DriverAttendanceLog", back_populates="driver", cascade="all, delete-orphan")
    trips = relationship("Trip", back_populates="driver")
    shipments = relationship("Shipment", back_populates="driver")


class DriverAttendanceLog(Base):
    __tablename__ = "driver_attendance_logs"

    id = Column(Integer, primary_key=True, index=True)
    driver_id = Column(Integer, ForeignKey("drivers.id"), index=True, nullable=False)
    action = Column(String(32), nullable=False)  # CHECK_IN, CHECK_OUT, BREAK_START, BREAK_END
    city = Column(String(80), default="Chennai")
    notes = Column(String(255), default="")
    recorded_at = Column(DateTime(timezone=True), default=utcnow)

    driver = relationship("Driver", back_populates="attendance_logs")
