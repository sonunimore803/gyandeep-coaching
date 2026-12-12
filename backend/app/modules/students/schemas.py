from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field

ClassLiteral = Literal["5th", "6th", "7th", "8th", "9th", "10th"]
ApprovalLiteral = Literal["pending", "approved", "rejected"]


class StudentOut(BaseModel):
    id: int
    registration_no: str
    student_name: str
    class_name: str
    school_name: str
    parent_name: str
    parent_whatsapp: str
    address: str
    photo_url: str | None
    approval_status: str
    rejection_reason: str | None
    is_active: bool
    class_teacher_name: str | None = None
    total_fees: float = 0.0
    total_paid: float = 0.0
    pending_fees: float = 0.0
    has_fee_plan: bool = False
    created_at: datetime
    updated_at: datetime


class StudentListResponse(BaseModel):
    items: list[StudentOut]
    total: int
    pending_count: int
    approved_count: int
    rejected_count: int


class PublicRegistrationResponse(BaseModel):
    message: str
    registration_no: str
    student_name: str
    class_name: str
    approval_status: str
    login_hint: str


class StudentUpdate(BaseModel):
    student_name: str | None = Field(None, min_length=2, max_length=120)
    class_name: ClassLiteral | None = None
    school_name: str | None = Field(None, min_length=2, max_length=180)
    parent_name: str | None = Field(None, min_length=2, max_length=120)
    parent_whatsapp: str | None = Field(None, min_length=10, max_length=20)
    address: str | None = Field(None, min_length=3, max_length=500)


class StudentApprovalRequest(BaseModel):
    approval_status: Literal["approved", "rejected", "pending"]
    rejection_reason: str | None = Field(None, max_length=255)


class StudentStatusRequest(BaseModel):
    is_active: bool
