from enum import Enum
from pydantic import BaseModel, ConfigDict, EmailStr, Field

class UserRole(str, Enum):
    ADMIN = 'admin'
    FLEET_MANAGER = 'fleet_manager'
    DISPATCHER = 'dispatcher'
    DRIVER = 'driver'

class UserRegister(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: UserRole = UserRole.DRIVER
    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)

class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    full_name: str
    email: EmailStr
    role: UserRole
    is_active: bool

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = 'bearer'
