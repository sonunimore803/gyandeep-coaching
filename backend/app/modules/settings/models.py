from datetime import datetime, timezone

from sqlalchemy import DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class CoachingSetting(Base):
    __tablename__ = "coaching_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    coaching_name: Mapped[str] = mapped_column(
        String(150),
        default="Gyandeep Coaching Classes",
        nullable=False,
    )
    tagline: Mapped[str] = mapped_column(
        String(255),
        default="ज्ञान का दीप, सफलता की राह • Excellence for Class 5th to 10th",
        nullable=False,
    )
    phone: Mapped[str] = mapped_column(String(20), default="+91 98765 43210", nullable=False)
    whatsapp_number: Mapped[str] = mapped_column(String(20), default="919876543210", nullable=False)
    email: Mapped[str] = mapped_column(String(120), default="contact@gyandeepcoaching.in", nullable=False)
    address: Mapped[str] = mapped_column(
        Text,
        default="Shiksha Bhawan, Main Market Road, Vidya Nagar",
        nullable=False,
    )
    academic_year: Mapped[str] = mapped_column(String(20), default="2026-27", nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
