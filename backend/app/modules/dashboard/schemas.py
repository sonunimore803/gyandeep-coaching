from datetime import date, datetime
from pydantic import BaseModel


class ClassStrengthItem(BaseModel):
    class_name: str
    student_count: int
    teacher_name: str | None = None


class MonthlyCollectionItem(BaseModel):
    month_key: str
    month_label: str
    amount_collected: float


class RecentPaymentItem(BaseModel):
    id: int
    receipt_number: str
    student_id: int
    student_name: str
    class_name: str
    amount_paid: float
    payment_date: date
    payment_mode: str


class PendingRegistrationItem(BaseModel):
    id: int
    registration_no: str
    student_name: str
    class_name: str
    parent_name: str
    parent_whatsapp: str
    created_at: datetime


class RecentAnnouncementItem(BaseModel):
    id: int
    title: str
    target_class: str | None
    priority: str
    created_at: datetime


class DashboardSummaryOut(BaseModel):
    total_approved_students: int
    pending_approvals: int
    total_fees_expected: float
    total_fees_collected: float
    total_fees_pending: float
    defaulters_count: int
    upcoming_tests_count: int = 0
    total_notes_count: int = 0
    scoped_classes: list[str]
    class_wise_strength: list[ClassStrengthItem]
    monthly_fee_collection: list[MonthlyCollectionItem]
    recent_payments: list[RecentPaymentItem]
    pending_registrations: list[PendingRegistrationItem]
    recent_announcements: list[RecentAnnouncementItem] = []
