from sqlalchemy import (
    Column,
    Integer,
    String,
    Date,
    DateTime,
    ForeignKey,
    UniqueConstraint
)

from sqlalchemy.sql import func

from app.core.database import Base


class Attendance(Base):

    __tablename__ = "attendance"

    __table_args__ = (
        UniqueConstraint(
            "driver_id",
            "attendance_date",
            name="uq_driver_attendance_date"
        ),
    )

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    driver_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False,
        index=True
    )

    attendance_date = Column(
        Date,
        nullable=False,
        index=True
    )

    status = Column(
        String,
        nullable=False,
        default="Present"
    )

    check_in = Column(
        DateTime(timezone=True),
        nullable=True
    )

    check_out = Column(
        DateTime(timezone=True),
        nullable=True
    )

    notes = Column(
        String,
        nullable=True
    )

    recorded_by = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False
    )