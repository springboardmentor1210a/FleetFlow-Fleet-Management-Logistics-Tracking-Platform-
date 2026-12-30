from sqlalchemy import Column, Integer, String, Boolean, Date
from app.core.database import Base
from app.core.roles import UserRole


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)

    username = Column(String, unique=True, index=True, nullable=False)
    full_name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)

    role = Column(
        String,
        default=UserRole.DRIVER.value,
        nullable=False
    )

    is_active = Column(Boolean, default=True)

    # Manual driver availability setting
    is_off_duty = Column(Boolean, default=False, nullable=False)

    # Driver licence details
    license_number = Column(String, nullable=True, unique=True)
    license_type = Column(String, nullable=True)
    license_expiry_date = Column(Date, nullable=True)