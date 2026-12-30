from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey
from sqlalchemy.sql import func

from app.core.database import Base


class Vehicle(Base):
    __tablename__ = "vehicles"

    id = Column(Integer, primary_key=True, index=True)

    registration_number = Column(
        String, unique=True, nullable=False, index=True
    )

    vehicle_type = Column(String, nullable=False)
    make = Column(String, nullable=True)
    model = Column(String, nullable=True)
    year = Column(Integer, nullable=True)

    capacity = Column(Float, nullable=True)
    fuel_type = Column(String, nullable=True)

    status = Column(String, default="Available", nullable=False)
    current_location = Column(String, nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    gps_updated_at = Column(DateTime(timezone=True), nullable=True)
    assigned_driver_id = Column(
        Integer, ForeignKey("users.id"), nullable=True
    )

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now()
    )