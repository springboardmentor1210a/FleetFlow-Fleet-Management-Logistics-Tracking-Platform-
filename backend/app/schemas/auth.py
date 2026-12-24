"""Pydantic schemas for Authentication, Users, Profile, and Password Management."""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserRegister(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    role: str = Field(default="Dispatcher")
    phone: str = Field(default="")
    department: str = Field(default="Operations")


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class OAuth2DemoRequest(BaseModel):
    provider: str = Field(default="google")
    email: EmailStr
    full_name: str = Field(default="SSO User")
    role: str = Field(default="Dispatcher")


class UserUpdateProfile(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=120)
    phone: Optional[str] = None
    department: Optional[str] = None
    notification_prefs: Optional[dict] = None


class AdminUserUpdate(BaseModel):
    role: Optional[str] = None
    is_active: Optional[bool] = None
    department: Optional[str] = None


class PasswordChangeRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=6, max_length=128)


class UserOut(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    phone: str
    department: str
    avatar_color: str
    oauth_provider: Optional[str] = None
    is_active: bool
    notification_prefs: Optional[dict] = None
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserOut
