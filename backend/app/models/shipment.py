"""Shipment, ShipmentEvent, and RoutePlan ORM models."""

from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, JSON, String
from sqlalchemy.orm import relationship
from app.core.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class Shipment(Base):
    __tablename__ = "shipments"

    id = Column(Integer, primary_key=True, index=True)
    tracking_number = Column(String(40), unique=True, index=True, nullable=False)
    customer_name = Column(String(140), nullable=False)
    customer_phone = Column(String(30), default="")
    customer_email = Column(String(180), default="")
    cargo_description = Column(String(255), nullable=False)
    weight_kg = Column(Float, default=500.0)
    priority = Column(String(24), default="Standard")  # Standard, Express, Critical

    pickup_address = Column(String(255), default="")
    pickup_city = Column(String(80), nullable=False)
    pickup_state = Column(String(80), nullable=False)
    pickup_lat = Column(Float, nullable=False)
    pickup_lng = Column(Float, nullable=False)

    delivery_address = Column(String(255), default="")
    delivery_city = Column(String(80), nullable=False)
    delivery_state = Column(String(80), nullable=False)
    delivery_lat = Column(Float, nullable=False)
    delivery_lng = Column(Float, nullable=False)

    status = Column(String(32), default="Created", index=True)  # Created, Assigned, In Transit, Delayed, Delivered, Cancelled
    progress_pct = Column(Float, default=0.0)
    route_strategy = Column(String(40), default="Fastest Route")
    distance_km = Column(Float, default=0.0)
    estimated_cost_inr = Column(Float, default=0.0)
    eta = Column(DateTime(timezone=True), nullable=True)
    delivered_at = Column(DateTime(timezone=True), nullable=True)

    vehicle_id = Column(Integer, ForeignKey("vehicles.id"), nullable=True)
    driver_id = Column(Integer, ForeignKey("drivers.id"), nullable=True)
    trip_id = Column(Integer, ForeignKey("trips.id"), nullable=True)
    delay_reason = Column(String(255), nullable=True)

    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    vehicle = relationship("Vehicle", back_populates="shipments")
    driver = relationship("Driver", back_populates="shipments")
    trip = relationship("Trip", back_populates="shipments")
    events = relationship("ShipmentEvent", back_populates="shipment", cascade="all, delete-orphan", order_by="ShipmentEvent.recorded_at.desc()")


class ShipmentEvent(Base):
    __tablename__ = "shipment_events"

    id = Column(Integer, primary_key=True, index=True)
    shipment_id = Column(Integer, ForeignKey("shipments.id"), index=True, nullable=False)
    status = Column(String(32), nullable=False)
    location_city = Column(String(80), nullable=False)
    location_state = Column(String(80), nullable=False)
    lat = Column(Float, nullable=True)
    lng = Column(Float, nullable=True)
    notes = Column(String(255), default="")
    recorded_at = Column(DateTime(timezone=True), default=utcnow)

    shipment = relationship("Shipment", back_populates="events")


class RoutePlan(Base):
    __tablename__ = "route_plans"

    id = Column(Integer, primary_key=True, index=True)
    origin_city = Column(String(80), nullable=False)
    destination_city = Column(String(80), nullable=False)
    selected_strategy = Column(String(40), nullable=False)
    distance_km = Column(Float, nullable=False)
    duration_min = Column(Float, nullable=False)
    fuel_liters_est = Column(Float, nullable=False)
    fuel_cost_inr_est = Column(Float, nullable=False)
    traffic_score = Column(Float, default=0.3)
    waypoints_json = Column(JSON, default=list)
    alternatives_json = Column(JSON, default=list)
    created_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
