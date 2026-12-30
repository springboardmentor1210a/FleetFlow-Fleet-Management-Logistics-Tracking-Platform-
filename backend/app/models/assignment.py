from sqlalchemy import (
    Column,
    Integer,
    String,
    Date,
    DateTime,
    ForeignKey
)

from sqlalchemy.sql import func

from app.core.database import Base


class Assignment(Base):

    __tablename__ = "assignments"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    vehicle_id = Column(
        Integer,
        ForeignKey("vehicles.id"),
        nullable=False
    )

    driver_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )

    # User who created the assignment
    created_by = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=True
    )

    # Existing assignment date
    assignment_date = Column(
        Date,
        nullable=False
    )

    # Trip scheduling details
    planned_departure_at = Column(
        DateTime(timezone=True),
        nullable=True
    )

    expected_arrival_at = Column(
        DateTime(timezone=True),
        nullable=True
    )

    starting_location = Column(
        String,
        nullable=False
    )

    destination = Column(
        String,
        nullable=False
    )

    # Existing assignment workflow
    status = Column(
        String,
        default="Active",
        nullable=False
    )

    # Existing delivery tracking workflow
    trip_status = Column(
        String,
        default="Assigned",
        nullable=False
    )

    notes = Column(
        String,
        nullable=True
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    completed_at = Column(
        DateTime(timezone=True),
        nullable=True
    )