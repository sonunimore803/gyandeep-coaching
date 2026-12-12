from datetime import datetime, timezone
from enum import StrEnum

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class ApprovalStatus(StrEnum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class Student(Base):
    __tablename__ = "students"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        unique=True,
        nullable=True,
    )
    registration_no: Mapped[str] = mapped_column(String(30), unique=True, index=True, nullable=False)
    student_name: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    class_name: Mapped[str] = mapped_column(String(10), index=True, nullable=False)
    school_name: Mapped[str] = mapped_column(String(180), nullable=False)
    parent_name: Mapped[str] = mapped_column(String(120), nullable=False)
    parent_whatsapp: Mapped[str] = mapped_column(String(20), index=True, nullable=False)
    address: Mapped[str] = mapped_column(Text, nullable=False)
    photo_url: Mapped[str | None] = mapped_column(String(255), nullable=True)

    approval_status: Mapped[str] = mapped_column(
        String(20),
        default=ApprovalStatus.PENDING.value,
        index=True,
        nullable=False,
    )
    rejection_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    approved_by: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    user = relationship("User", back_populates="student_profile", foreign_keys=[user_id])
    fee_plan = relationship(
        "StudentFeePlan",
        back_populates="student",
        uselist=False,
        cascade="all, delete-orphan",
    )
    payments = relationship(
        "FeePayment",
        back_populates="student",
        order_by="desc(FeePayment.payment_date), desc(FeePayment.id)",
        cascade="all, delete-orphan",
    )
