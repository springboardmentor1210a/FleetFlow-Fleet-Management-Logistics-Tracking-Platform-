from sqlalchemy import (
    Column,
    Integer,
    Float,
    String,
    Date,
    DateTime,
    ForeignKey
)

from sqlalchemy.sql import func

from app.core.database import Base


class FuelRecord(Base):

    __tablename__ = "fuel_records"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    vehicle_id = Column(
        Integer,
        ForeignKey("vehicles.id"),
        nullable=False,
        index=True
    )

    assignment_id = Column(
        Integer,
        ForeignKey("assignments.id"),
        nullable=True
    )

    fuel_date = Column(
        Date,
        nullable=False
    )

    fuel_type = Column(
        String,
        nullable=False
    )

    quantity = Column(
        Float,
        nullable=False
    )

    cost = Column(
        Float,
        nullable=False
    )

    odometer_reading = Column(
        Float,
        nullable=False
    )

    fuel_station = Column(
        String,
        nullable=True
    )

    notes = Column(
        String,
        nullable=True
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )