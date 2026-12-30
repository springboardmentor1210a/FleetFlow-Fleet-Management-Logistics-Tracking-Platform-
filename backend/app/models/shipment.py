from sqlalchemy import (
    Column,
    Integer,
    String,
    Text,
    DateTime,
    ForeignKey
)

from sqlalchemy.sql import func

from app.core.database import Base


class Shipment(Base):

    __tablename__ = "shipments"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    tracking_number = Column(
        String,
        unique=True,
        index=True,
        nullable=False
    )

    shipment_name = Column(
        String,
        nullable=False
    )

    description = Column(
        Text,
        nullable=True
    )

    pickup_location = Column(
        String,
        nullable=False
    )

    delivery_location = Column(
        String,
        nullable=False
    )

    # Link shipment with an existing vehicle-driver assignment
    assignment_id = Column(
        Integer,
        ForeignKey("assignments.id"),
        nullable=True
    )

    # Shipment delivery workflow
    status = Column(
        String,
        default="Created",
        nullable=False
    )

    created_by = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=True
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    updated_at = Column(
        DateTime(timezone=True),
        onupdate=func.now(),
        nullable=True
    )

    delivered_at = Column(
        DateTime(timezone=True),
        nullable=True
    )