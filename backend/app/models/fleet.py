"""Vehicle, Trip, FuelLog, and GPSTelemetryLog ORM models."""

from datetime import date, datetime, timezone
from sqlalchemy import Column, Date, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import relationship
from app.core.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class Vehicle(Base):
    __tablename__ = "vehicles"

    id = Column(Integer, primary_key=True, index=True)
    vehicle_code = Column(String(32), unique=True, index=True, nullable=False)
    registration_number = Column(String(32), unique=True, index=True, nullable=False)
    make_model = Column(String(100), default="Tata Prima 5530.S")
    vehicle_type = Column(String(50), nullable=False)
    capacity_kg = Column(Float, nullable=False)
    fuel_type = Column(String(32), nullable=False)
    fuel_efficiency_kmpl = Column(Float, default=5.5)
    current_fuel_level_pct = Column(Float, default=85.0)
    odometer_km = Column(Float, default=0.0)
    current_status = Column(String(32), default="Available", index=True)  # Available, In Transit, Maintenance, Idle
    assigned_driver_id = Column(Integer, ForeignKey("drivers.id"), nullable=True)

    current_city = Column(String(80), default="Chennai")
    current_state = Column(String(80), default="Tamil Nadu")
    current_lat = Column(Float, default=13.0827)
    current_lng = Column(Float, default=80.2707)
    current_speed_kmph = Column(Float, default=0.0)
    telemetry_source = Column(String(32), default="SIMULATED_DEMO")

    last_service_date = Column(Date, default=date.today)
    last_service_odometer_km = Column(Float, default=0.0)
    health_score = Column(Float, default=92.0)
    last_telemetry_at = Column(DateTime(timezone=True), default=utcnow)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    assigned_driver = relationship("Driver", back_populates="assigned_vehicle")
    trips = relationship("Trip", back_populates="vehicle")
    shipments = relationship("Shipment", back_populates="vehicle")
    maintenance_records = relationship("MaintenanceRecord", back_populates="vehicle", cascade="all, delete-orphan")
    fuel_logs = relationship("FuelLog", back_populates="vehicle", cascade="all, delete-orphan")
    telemetry_logs = relationship("GPSTelemetryLog", back_populates="vehicle", cascade="all, delete-orphan")


class Trip(Base):
    __tablename__ = "trips"

    id = Column(Integer, primary_key=True, index=True)
    trip_code = Column(String(32), unique=True, index=True, nullable=False)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id"), nullable=False)
    driver_id = Column(Integer, ForeignKey("drivers.id"), nullable=False)
    origin_city = Column(String(80), nullable=False)
    origin_state = Column(String(80), nullable=False)
    origin_lat = Column(Float, nullable=False)
    origin_lng = Column(Float, nullable=False)
    destination_city = Column(String(80), nullable=False)
    destination_state = Column(String(80), nullable=False)
    destination_lat = Column(Float, nullable=False)
    destination_lng = Column(Float, nullable=False)
    route_strategy = Column(String(40), default="Fastest Route")
    planned_distance_km = Column(Float, default=0.0)
    estimated_duration_min = Column(Float, default=0.0)
    traffic_level = Column(String(24), default="Moderate")
    status = Column(String(32), default="Scheduled", index=True)  # Scheduled, Active, Completed, Cancelled
    scheduled_start = Column(DateTime(timezone=True), default=utcnow)
    actual_start = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    vehicle = relationship("Vehicle", back_populates="trips")
    driver = relationship("Driver", back_populates="trips")
    shipments = relationship("Shipment", back_populates="trip")


class FuelLog(Base):
    __tablename__ = "fuel_logs"

    id = Column(Integer, primary_key=True, index=True)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id"), index=True, nullable=False)
    driver_id = Column(Integer, ForeignKey("drivers.id"), nullable=True)
    liters = Column(Float, nullable=False)
    cost_inr = Column(Float, nullable=False)
    odometer_km = Column(Float, default=0.0)
    efficiency_kmpl = Column(Float, default=5.5)
    station_city = Column(String(80), default="Chennai")
    recorded_at = Column(DateTime(timezone=True), default=utcnow)

    vehicle = relationship("Vehicle", back_populates="fuel_logs")


class GPSTelemetryLog(Base):
    __tablename__ = "gps_telemetry_logs"

    id = Column(Integer, primary_key=True, index=True)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id"), index=True, nullable=False)
    lat = Column(Float, nullable=False)
    lng = Column(Float, nullable=False)
    speed_kmph = Column(Float, default=0.0)
    heading_deg = Column(Float, default=0.0)
    fuel_level_pct = Column(Float, default=80.0)
    source = Column(String(32), default="SIMULATED_DEMO")
    recorded_at = Column(DateTime(timezone=True), default=utcnow)

    vehicle = relationship("Vehicle", back_populates="telemetry_logs")
