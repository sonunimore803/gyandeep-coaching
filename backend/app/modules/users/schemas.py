from datetime import datetime
from typing import Literal
from pydantic import BaseModel, EmailStr, Field, field_validator

from app.core.config import ALLOWED_CLASSES

ClassNameLiteral = Literal["5th", "6th", "7th", "8th", "9th", "10th"]


class TeacherCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(..., min_length=10, max_length=20)
    password: str = Field(..., min_length=6, max_length=128)
    title_prefix: Literal["Sir", "Mam"] = "Sir"
    assigned_classes: list[ClassNameLiteral] = []
    reassign_conflicts: bool = False

    @field_validator("assigned_classes")
    @classmethod
    def dedupe_classes(cls, v: list[str]) -> list[str]:
        seen: list[str] = []
        for cls_name in ALLOWED_CLASSES:
            if cls_name in v and cls_name not in seen:
                seen.append(cls_name)
        return seen


class TeacherUpdate(BaseModel):
    full_name: str | None = Field(None, min_length=2, max_length=120)
    email: EmailStr | None = None
    phone: str | None = Field(None, min_length=10, max_length=20)
    password: str | None = Field(None, min_length=6, max_length=128)
    title_prefix: Literal["Sir", "Mam"] | None = None
    is_active: bool | None = None
    assigned_classes: list[ClassNameLiteral] | None = None
    reassign_conflicts: bool = False


class TeacherOut(BaseModel):
    id: int
    full_name: str
    email: str | None
    phone: str | None
    role: str
    title_prefix: str | None
    is_active: bool
    assigned_classes: list[str]
    student_count: int = 0
    created_at: datetime


class ClassAssignmentEntry(BaseModel):
    class_name: ClassNameLiteral
    teacher_id: int | None = None
    teacher_name: str | None = None
    title_prefix: str | None = None


class ClassMapUpdateItem(BaseModel):
    class_name: ClassNameLiteral
    teacher_id: int | None = None


class ClassMapUpdateRequest(BaseModel):
    assignments: list[ClassMapUpdateItem]
