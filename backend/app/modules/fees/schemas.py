from datetime import date, datetime
from typing import Literal
from pydantic import BaseModel, Field, model_validator

FeeTypeLiteral = Literal["monthly", "full_year"]
PaymentModeLiteral = Literal["cash", "upi", "bank"]


class FeePlanUpsertRequest(BaseModel):
    academic_year: str = Field("2026-27", min_length=4, max_length=20)
    fee_type: FeeTypeLiteral
    monthly_amount: float | None = Field(None, gt=0)
    duration_months: int | None = Field(None, ge=1, le=24)
    base_fees: float | None = Field(None, gt=0)
    discount_amount: float = Field(0.0, ge=0)
    notes: str | None = Field(None, max_length=500)

    @model_validator(mode="after")
    def validate_amounts(self):
        if self.fee_type == "monthly":
            if self.base_fees is None:
                if self.monthly_amount is None or self.duration_months is None:
                    raise ValueError("Provide monthly_amount and duration_months (or base_fees) for monthly plans.")
                self.base_fees = round(self.monthly_amount * self.duration_months, 2)
        else:
            if self.base_fees is None:
                raise ValueError("base_fees is required for full_year fee plans.")

        if self.discount_amount > self.base_fees:
            raise ValueError("Discount cannot exceed base fees.")
        return self


class FeePlanOut(BaseModel):
    id: int
    student_id: int
    academic_year: str
    fee_type: str
    monthly_amount: float | None
    duration_months: int | None
    base_fees: float
    discount_amount: float
    total_fees: float
    notes: str | None
    updated_at: datetime


class FeePaymentCreateRequest(BaseModel):
    amount_paid: float = Field(..., gt=0)
    payment_date: date
    payment_mode: PaymentModeLiteral
    reference_no: str | None = Field(None, max_length=100)
    note: str | None = Field(None, max_length=500)


class FeePaymentOut(BaseModel):
    id: int
    receipt_number: str
    student_id: int
    amount_paid: float
    payment_date: date
    payment_mode: str
    reference_no: str | None
    note: str | None
    recorded_by_name: str | None = None
    created_at: datetime


class StudentFeeSummaryItem(BaseModel):
    student_id: int
    registration_no: str
    student_name: str
    class_name: str
    parent_name: str
    parent_whatsapp: str
    photo_url: str | None
    has_fee_plan: bool
    fee_type: str | None = None
    academic_year: str | None = None
    total_fees: float
    total_paid: float
    pending_fees: float
    payment_count: int
    last_payment_date: date | None = None


class StudentFeeLedgerOut(BaseModel):
    student_id: int
    registration_no: str
    student_name: str
    class_name: str
    school_name: str
    parent_name: str
    parent_whatsapp: str
    photo_url: str | None
    approval_status: str
    is_active: bool
    fee_plan: FeePlanOut | None
    total_fees: float
    total_paid: float
    pending_fees: float
    payments: list[FeePaymentOut]


class FeeLedgerListResponse(BaseModel):
    items: list[StudentFeeSummaryItem]
    total_students: int
    total_expected_fees: float
    total_collected_fees: float
    total_pending_fees: float
    defaulters_count: int
