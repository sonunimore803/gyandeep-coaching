from typing import Literal
from pydantic import BaseModel, EmailStr, Field


class LoginRequest(BaseModel):
    identifier: str = Field(..., min_length=3, max_length=255, description="Email, WhatsApp/Phone, or Registration No")
    password: str = Field(..., min_length=1, max_length=128)
    portal_type: Literal["any", "staff", "student"] = "any"


class RefreshRequest(BaseModel):
    refresh_token: str = Field(..., min_length=10)


class LogoutRequest(BaseModel):
    refresh_token: str | None = None


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=6, max_length=128)


class ProfileUpdateRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr | None = None
    phone: str | None = Field(None, min_length=10, max_length=20)


class UserSummary(BaseModel):
    id: int
    full_name: str
    email: str | None
    phone: str | None
    role: str
    title_prefix: str | None
    is_active: bool
    assigned_classes: list[str] = []
    student_id: int | None = None
    registration_no: str | None = None
    class_name: str | None = None


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserSummary
