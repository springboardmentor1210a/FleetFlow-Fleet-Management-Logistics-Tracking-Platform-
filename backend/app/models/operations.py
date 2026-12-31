from datetime import date, datetime
from sqlalchemy import Date, DateTime, Float, ForeignKey, String, Text, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base
from app.models.entities import utcnow


class DriverProfile(Base):
    __tablename__ = "driver_profiles"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), primary_key=True)
    license_number: Mapped[str] = mapped_column(String(80))
    license_expires: Mapped[date | None] = mapped_column(Date)


class Attendance(Base):
    __tablename__ = "attendance"
    id: Mapped[int] = mapped_column(primary_key=True)
    driver_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    day: Mapped[date] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(20))
    __table_args__ = (UniqueConstraint("driver_id", "day"),)


class Maintenance(Base):
    __tablename__ = "maintenance"
    id: Mapped[int] = mapped_column(primary_key=True)
    vehicle_id: Mapped[str] = mapped_column(ForeignKey("vehicles.id"), index=True)
    category: Mapped[str] = mapped_column(String(40))
    due_on: Mapped[date] = mapped_column(Date, index=True)
    completed_on: Mapped[date | None] = mapped_column(Date)
    notes: Mapped[str] = mapped_column(Text, default="")
    result: Mapped[str | None] = mapped_column(String(30))


class Fuel(Base):
    __tablename__ = "fuel_logs"
    id: Mapped[int] = mapped_column(primary_key=True)
    vehicle_id: Mapped[str] = mapped_column(ForeignKey("vehicles.id"), index=True)
    recorded_on: Mapped[date] = mapped_column(Date)
    liters: Mapped[float] = mapped_column(Float)
    distance_km: Mapped[float] = mapped_column(Float)
    cost: Mapped[float] = mapped_column(Float)
    __table_args__ = (CheckConstraint("liters > 0 and distance_km > 0 and cost >= 0"),)


class Event(Base):
    __tablename__ = "operations_events"
    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(40), index=True)
    subject: Mapped[str] = mapped_column(String(80), index=True)
    message: Mapped[str] = mapped_column(Text)
    driver_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    dedupe_key: Mapped[str | None] = mapped_column(String(120), unique=True)


class NotificationReceipt(Base):
    __tablename__ = "notification_receipts"
    event_id: Mapped[int] = mapped_column(ForeignKey("operations_events.id"), primary_key=True)
    channel: Mapped[str] = mapped_column(String(20), primary_key=True)
    sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
