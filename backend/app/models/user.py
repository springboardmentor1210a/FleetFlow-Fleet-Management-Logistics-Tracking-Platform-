"""User ORM model supporting RBAC and OAuth2 metadata."""

from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Integer, JSON, String
from sqlalchemy.orm import relationship
from app.core.database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(180), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(32), nullable=False, default="Dispatcher", index=True)
    phone = Column(String(30), default="")
    department = Column(String(80), default="Operations")
    avatar_color = Column(String(30), default="#7C3AED")
    oauth_provider = Column(String(40), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    notification_prefs = Column(
        JSON,
        default=lambda: {
            "email_alerts": True,
            "sms_alerts": True,
            "push_alerts": True,
            "maintenance_reminders": True,
            "delay_alerts": True,
        },
    )
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    driver_profile = relationship("Driver", back_populates="user", uselist=False)
