from datetime import date
from decimal import Decimal

from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.core.config import ALLOWED_CLASSES
from app.core.dependencies import get_scoped_classes
from app.modules.announcements.models import Announcement
from app.modules.dashboard.schemas import (
    ClassStrengthItem,
    DashboardSummaryOut,
    MonthlyCollectionItem,
    PendingRegistrationItem,
    RecentAnnouncementItem,
    RecentPaymentItem,
)
from app.modules.fees.models import FeePayment
from app.modules.notes.models import Note
from app.modules.students.models import ApprovalStatus, Student
from app.modules.tests.models import Test
from app.modules.users.models import TeacherClassAssignment, User


def _last_n_months(n: int = 6) -> list[tuple[str, str]]:
    today = date.today()
    months: list[tuple[str, str]] = []
    year, month = today.year, today.month
    for _ in range(n):
        d = date(year, month, 1)
        months.append((d.strftime("%Y-%m"), d.strftime("%b %Y")))
        month -= 1
        if month == 0:
            month = 12
            year -= 1
    months.reverse()
    return months


def get_dashboard_summary(db: Session, current_user: User) -> DashboardSummaryOut:
    scoped_classes = get_scoped_classes(db, current_user)
    target_classes = list(ALLOWED_CLASSES) if scoped_classes is None else scoped_classes

    # Teacher map
    assignments = (
        db.query(TeacherClassAssignment)
        .options(joinedload(TeacherClassAssignment.teacher))
        .all()
    )
    teacher_by_class = {
        row.class_name: (
            f"{row.teacher.full_name} ({row.teacher.title_prefix})"
            if row.teacher and row.teacher.title_prefix
            else (row.teacher.full_name if row.teacher else None)
        )
        for row in assignments
    }

    if not target_classes:
        return DashboardSummaryOut(
            total_approved_students=0,
            pending_approvals=0,
            total_fees_expected=0.0,
            total_fees_collected=0.0,
            total_fees_pending=0.0,
            defaulters_count=0,
            upcoming_tests_count=0,
            total_notes_count=0,
            scoped_classes=[],
            class_wise_strength=[],
            monthly_fee_collection=[
                MonthlyCollectionItem(month_key=k, month_label=lbl, amount_collected=0.0)
                for k, lbl in _last_n_months(6)
            ],
            recent_payments=[],
            pending_registrations=[],
            recent_announcements=[],
        )

    students = (
        db.query(Student)
        .options(joinedload(Student.fee_plan), joinedload(Student.payments))
        .filter(Student.class_name.in_(target_classes))
        .all()
    )

    approved_active = [
        s for s in students
        if s.approval_status == ApprovalStatus.APPROVED.value and s.is_active
    ]
    pending_list = [
        s for s in students
        if s.approval_status == ApprovalStatus.PENDING.value
    ]
    pending_list.sort(key=lambda s: s.id, reverse=True)

    total_expected = 0.0
    total_collected = 0.0
    total_pending = 0.0
    defaulters_count = 0

    class_counts = {cls: 0 for cls in target_classes}
    all_payments: list[tuple[FeePayment, Student]] = []

    for s in approved_active:
        if s.class_name in class_counts:
            class_counts[s.class_name] += 1

        t_fees = float(s.fee_plan.total_fees) if s.fee_plan else 0.0
        t_paid = float(sum((p.amount_paid for p in s.payments), Decimal("0.00")))
        pending = max(t_fees - t_paid, 0.0) if s.fee_plan else 0.0

        total_expected += t_fees
        total_collected += t_paid
        total_pending += pending
        if pending > 0:
            defaulters_count += 1

        for p in s.payments:
            all_payments.append((p, s))

    # Monthly fee collection for last 6 months
    month_buckets = {k: 0.0 for k, _ in _last_n_months(6)}
    for p, _ in all_payments:
        m_key = p.payment_date.strftime("%Y-%m")
        if m_key in month_buckets:
            month_buckets[m_key] += float(p.amount_paid)

    monthly_collection = [
        MonthlyCollectionItem(
            month_key=k,
            month_label=lbl,
            amount_collected=round(month_buckets[k], 2),
        )
        for k, lbl in _last_n_months(6)
    ]

    all_payments.sort(key=lambda pair: (pair[0].payment_date, pair[0].id), reverse=True)
    recent_payments = [
        RecentPaymentItem(
            id=p.id,
            receipt_number=p.receipt_number,
            student_id=s.id,
            student_name=s.student_name,
            class_name=s.class_name,
            amount_paid=float(p.amount_paid),
            payment_date=p.payment_date,
            payment_mode=p.payment_mode,
        )
        for p, s in all_payments[:5]
    ]

    class_wise_strength = [
        ClassStrengthItem(
            class_name=cls,
            student_count=class_counts[cls],
            teacher_name=teacher_by_class.get(cls),
        )
        for cls in target_classes
    ]

    tests_count = (
        db.query(Test)
        .filter(Test.class_name.in_(target_classes), Test.is_published.is_(True))
        .count()
    )
    notes_count = (
        db.query(Note)
        .filter(Note.class_name.in_(target_classes))
        .count()
    )
    announcements = (
        db.query(Announcement)
        .filter(
            or_(
                Announcement.target_class.is_(None),
                Announcement.target_class.in_(target_classes),
            )
        )
        .order_by(Announcement.created_at.desc(), Announcement.id.desc())
        .limit(4)
        .all()
    )

    return DashboardSummaryOut(
        total_approved_students=len(approved_active),
        pending_approvals=len(pending_list),
        total_fees_expected=round(total_expected, 2),
        total_fees_collected=round(total_collected, 2),
        total_fees_pending=round(total_pending, 2),
        defaulters_count=defaulters_count,
        upcoming_tests_count=tests_count,
        total_notes_count=notes_count,
        scoped_classes=target_classes,
        class_wise_strength=class_wise_strength,
        monthly_fee_collection=monthly_collection,
        recent_payments=recent_payments,
        pending_registrations=[
            PendingRegistrationItem(
                id=s.id,
                registration_no=s.registration_no,
                student_name=s.student_name,
                class_name=s.class_name,
                parent_name=s.parent_name,
                parent_whatsapp=s.parent_whatsapp,
                created_at=s.created_at,
            )
            for s in pending_list[:5]
        ],
        recent_announcements=[
            RecentAnnouncementItem(
                id=a.id,
                title=a.title,
                target_class=a.target_class,
                priority=a.priority,
                created_at=a.created_at,
            )
            for a in announcements
        ],
    )
