from datetime import date

from app.core.roles import UserRole
from pydantic import BaseModel, EmailStr, Field


# User registration schema
class UserCreate(BaseModel):
    full_name: str = Field(min_length=2)
    email: EmailStr
    password: str = Field(min_length=8)
    role: UserRole = UserRole.DRIVER


# User login schema
class UserLogin(BaseModel):
    email: EmailStr
    password: str


# User profile update schema
class UserUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2)
    username: str | None = Field(default=None, min_length=2)
    email: EmailStr | None = None

    # Driver licence details
    license_number: str | None = None
    license_expiry_date: date | None = None


# User response schema
class UserResponse(BaseModel):
    id: int
    username: str
    full_name: str
    email: EmailStr
    role: str
    is_active: bool

    # Driver licence details
    license_number: str | None = None
    license_expiry_date: date | None = None

    class Config:
        from_attributes = True


# JWT token response schema
class Token(BaseModel):
    access_token: str
    token_type: str


# JWT token data schema
class TokenData(BaseModel):
    email: str | None = None


# User role update schema
class UserRoleUpdate(BaseModel):
    role: UserRole


# Change password schema
class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8)