from pydantic import BaseModel, EmailStr, Field


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=32)

    new_password: str = Field(
        min_length=8,
        description="New password must contain at least 8 characters"
    )