from datetime import datetime
from pydantic import BaseModel, EmailStr, Field


class CoachingSettingOut(BaseModel):
    coaching_name: str
    tagline: str
    phone: str
    whatsapp_number: str
    email: str
    address: str
    academic_year: str
    updated_at: datetime


class CoachingSettingUpdate(BaseModel):
    coaching_name: str = Field(..., min_length=2, max_length=150)
    tagline: str = Field(..., min_length=2, max_length=255)
    phone: str = Field(..., min_length=6, max_length=20)
    whatsapp_number: str = Field(..., min_length=10, max_length=20)
    email: EmailStr
    address: str = Field(..., min_length=3, max_length=500)
    academic_year: str = Field(..., min_length=4, max_length=20)
