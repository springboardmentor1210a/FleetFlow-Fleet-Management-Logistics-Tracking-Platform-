from sqlalchemy import (
    Column,
    Integer,
    String,
    Date,
    DateTime,
    Time,
    Float,
    ForeignKey
)
from sqlalchemy.sql import func

from app.core.database import Base


class Maintenance(Base):
    __tablename__ = "maintenance"

    id = Column(Integer, primary_key=True, index=True)

    maintenance_number = Column(
        String,
        unique=True,
        nullable=False,
        index=True
    )

    vehicle_id = Column(
        Integer,
        ForeignKey("vehicles.id"),
        nullable=False
    )

    maintenance_type = Column(String, nullable=False)

    description = Column(String, nullable=False)

    service_date = Column(Date, nullable=False)

    scheduled_start_time = Column(Time, nullable=False)

    expected_completion = Column(DateTime, nullable=False)

    actual_completion_date = Column(Date, nullable=True)

    cost = Column(Float, default=0, nullable=False)

    notes = Column(String, nullable=True)

    status = Column(
        String,
        default="Scheduled",
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )