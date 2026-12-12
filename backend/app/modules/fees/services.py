from datetime import datetime, timezone
from decimal import Decimal

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.core.dependencies import ensure_class_access, get_scoped_classes
from app.modules.fees.models import FeePayment, StudentFeePlan
from app.modules.fees.pdf_service import generate_fee_receipt_pdf
from app.modules.fees.schemas import (
    FeeLedgerListResponse,
    FeePaymentCreateRequest,
    FeePaymentOut,
    FeePlanOut,
    FeePlanUpsertRequest,
    StudentFeeLedgerOut,
    StudentFeeSummaryItem,
)
from app.modules.settings.models import CoachingSetting
from app.modules.students.models import ApprovalStatus, Student
from app.modules.students.services import validate_class_name
from app.modules.users.models import User, UserRole


def _generate_receipt_number(db: Session) -> str:
    year = datetime.now(timezone.utc).year
    prefix = f"GYN-REC-{year}-"
    last_payment = (
        db.query(FeePayment)
        .filter(FeePayment.receipt_number.like(f"{prefix}%"))
        .order_by(FeePayment.id.desc())
        .first()
    )
    seq = 1
    if last_payment:
        try:
            seq = int(last_payment.receipt_number.split("-")[-1]) + 1
        except ValueError:
            seq = (db.query(func.count(FeePayment.id)).scalar() or 0) + 1
    while db.query(FeePayment).filter(FeePayment.receipt_number == f"{prefix}{seq:04d}").first():
        seq += 1
    return f"{prefix}{seq:04d}"


def _serialize_plan(plan: StudentFeePlan | None) -> FeePlanOut | None:
    if not plan:
        return None
    return FeePlanOut(
        id=plan.id,
        student_id=plan.student_id,
        academic_year=plan.academic_year,
        fee_type=plan.fee_type,
        monthly_amount=float(plan.monthly_amount) if plan.monthly_amount is not None else None,
        duration_months=plan.duration_months,
        base_fees=float(plan.base_fees),
        discount_amount=float(plan.discount_amount),
        total_fees=float(plan.total_fees),
        notes=plan.notes,
        updated_at=plan.updated_at,
    )


def _serialize_payment(payment: FeePayment) -> FeePaymentOut:
    recorder_name = payment.recorder.full_name if payment.recorder else None
    return FeePaymentOut(
        id=payment.id,
        receipt_number=payment.receipt_number,
        student_id=payment.student_id,
        amount_paid=float(payment.amount_paid),
        payment_date=payment.payment_date,
        payment_mode=payment.payment_mode,
        reference_no=payment.reference_no,
        note=payment.note,
        recorded_by_name=recorder_name,
        created_at=payment.created_at,
    )


def _get_student_with_access(db: Session, current_user: User, student_id: int) -> Student:
    student = (
        db.query(Student)
        .options(
            joinedload(Student.fee_plan),
            joinedload(Student.payments).joinedload(FeePayment.recorder),
        )
        .filter(Student.id == student_id)
        .first()
    )
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    if current_user.role == UserRole.STUDENT.value:
        if student.user_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    else:
        ensure_class_access(db, current_user, student.class_name)

    return student


def get_student_fee_ledger(db: Session, current_user: User, student_id: int) -> StudentFeeLedgerOut:
    student = _get_student_with_access(db, current_user, student_id)
    total_fees = float(student.fee_plan.total_fees) if student.fee_plan else 0.0
    total_paid = float(sum((p.amount_paid for p in student.payments), Decimal("0.00")))
    pending = max(total_fees - total_paid, 0.0) if student.fee_plan else 0.0

    return StudentFeeLedgerOut(
        student_id=student.id,
        registration_no=student.registration_no,
        student_name=student.student_name,
        class_name=student.class_name,
        school_name=student.school_name,
        parent_name=student.parent_name,
        parent_whatsapp=student.parent_whatsapp,
        photo_url=student.photo_url,
        approval_status=student.approval_status,
        is_active=student.is_active,
        fee_plan=_serialize_plan(student.fee_plan),
        total_fees=round(total_fees, 2),
        total_paid=round(total_paid, 2),
        pending_fees=round(pending, 2),
        payments=[_serialize_payment(p) for p in student.payments],
    )


def upsert_fee_plan(
    db: Session,
    current_user: User,
    student_id: int,
    payload: FeePlanUpsertRequest,
) -> StudentFeeLedgerOut:
    student = _get_student_with_access(db, current_user, student_id)
    if student.approval_status != ApprovalStatus.APPROVED.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Fee plan can only be configured for approved students.",
        )

    base = Decimal(str(round(payload.base_fees or 0.0, 2)))
    discount = Decimal(str(round(payload.discount_amount, 2)))
    total_fees = base - discount

    total_paid_already = sum((p.amount_paid for p in student.payments), Decimal("0.00"))
    if total_fees < total_paid_already:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Net total fees (Rs. {total_fees:.2f}) cannot be less than already paid amount (Rs. {total_paid_already:.2f}).",
        )

    plan = student.fee_plan
    if not plan:
        plan = StudentFeePlan(student_id=student.id)

    plan.academic_year = payload.academic_year.strip()
    plan.fee_type = payload.fee_type
    plan.monthly_amount = (
        Decimal(str(round(payload.monthly_amount, 2)))
        if payload.fee_type == "monthly" and payload.monthly_amount is not None
        else None
    )
    plan.duration_months = payload.duration_months if payload.fee_type == "monthly" else None
    plan.base_fees = base
    plan.discount_amount = discount
    plan.total_fees = total_fees
    plan.notes = payload.notes.strip() if payload.notes else None
    plan.updated_by = current_user.id

    db.add(plan)
    db.commit()
    return get_student_fee_ledger(db, current_user, student_id)


def record_fee_payment(
    db: Session,
    current_user: User,
    student_id: int,
    payload: FeePaymentCreateRequest,
) -> FeePaymentOut:
    student = _get_student_with_access(db, current_user, student_id)
    if student.approval_status != ApprovalStatus.APPROVED.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot record payment for a student who is not approved.",
        )
    if not student.fee_plan:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please configure a fee plan for this student before recording a payment.",
        )

    amount = Decimal(str(round(payload.amount_paid, 2)))
    total_paid = sum((p.amount_paid for p in student.payments), Decimal("0.00"))
    pending = student.fee_plan.total_fees - total_paid

    if pending <= Decimal("0.00"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This student's fees are already fully paid.",
        )
    if amount > pending:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Payment amount (Rs. {amount:.2f}) exceeds pending balance (Rs. {pending:.2f}).",
        )

    payment = FeePayment(
        receipt_number=_generate_receipt_number(db),
        student_id=student.id,
        fee_plan_id=student.fee_plan.id,
        amount_paid=amount,
        payment_date=payload.payment_date,
        payment_mode=payload.payment_mode,
        reference_no=payload.reference_no.strip() if payload.reference_no else None,
        note=payload.note.strip() if payload.note else None,
        recorded_by=current_user.id,
    )
    db.add(payment)
    db.commit()
    db.refresh(payment)
    return _serialize_payment(payment)


def list_fee_summaries(
    db: Session,
    current_user: User,
    *,
    class_name: str | None = None,
    status_filter: str | None = None,
    search: str | None = None,
    defaulters_only: bool = False,
) -> FeeLedgerListResponse:
    scoped_classes = get_scoped_classes(db, current_user)
    if class_name:
        validate_class_name(class_name)
        if scoped_classes is not None and class_name not in scoped_classes:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied: Class {class_name} is not assigned to you.",
            )

    query = (
        db.query(Student)
        .options(joinedload(Student.fee_plan), joinedload(Student.payments))
        .filter(
            Student.approval_status == ApprovalStatus.APPROVED.value,
            Student.is_active.is_(True),
        )
    )
    if scoped_classes is not None:
        if not scoped_classes:
            return FeeLedgerListResponse(
                items=[],
                total_students=0,
                total_expected_fees=0.0,
                total_collected_fees=0.0,
                total_pending_fees=0.0,
                defaulters_count=0,
            )
        query = query.filter(Student.class_name.in_(scoped_classes))

    if class_name:
        query = query.filter(Student.class_name == class_name)

    students = query.order_by(Student.class_name.asc(), Student.student_name.asc()).all()

    total_expected = 0.0
    total_collected = 0.0
    total_pending = 0.0
    defaulters_count = 0

    all_summaries: list[StudentFeeSummaryItem] = []
    for s in students:
        t_fees = float(s.fee_plan.total_fees) if s.fee_plan else 0.0
        t_paid = float(sum((p.amount_paid for p in s.payments), Decimal("0.00")))
        pending = max(t_fees - t_paid, 0.0) if s.fee_plan else 0.0

        total_expected += t_fees
        total_collected += t_paid
        total_pending += pending
        if pending > 0:
            defaulters_count += 1

        last_date = s.payments[0].payment_date if s.payments else None
        all_summaries.append(
            StudentFeeSummaryItem(
                student_id=s.id,
                registration_no=s.registration_no,
                student_name=s.student_name,
                class_name=s.class_name,
                parent_name=s.parent_name,
                parent_whatsapp=s.parent_whatsapp,
                photo_url=s.photo_url,
                has_fee_plan=s.fee_plan is not None,
                fee_type=s.fee_plan.fee_type if s.fee_plan else None,
                academic_year=s.fee_plan.academic_year if s.fee_plan else None,
                total_fees=round(t_fees, 2),
                total_paid=round(t_paid, 2),
                pending_fees=round(pending, 2),
                payment_count=len(s.payments),
                last_payment_date=last_date,
            )
        )

    filtered = all_summaries
    if defaulters_only or status_filter == "pending":
        filtered = [item for item in filtered if item.pending_fees > 0]
    elif status_filter == "paid":
        filtered = [item for item in filtered if item.has_fee_plan and item.pending_fees == 0]
    elif status_filter == "no_plan":
        filtered = [item for item in filtered if not item.has_fee_plan]

    if search and search.strip():
        q = search.strip().lower()
        filtered = [
            item
            for item in filtered
            if q in item.student_name.lower()
            or q in item.parent_name.lower()
            or q in item.registration_no.lower()
            or q in item.parent_whatsapp.lower()
        ]

    if defaulters_only:
        filtered.sort(key=lambda item: -item.pending_fees)

    return FeeLedgerListResponse(
        items=filtered,
        total_students=len(filtered),
        total_expected_fees=round(total_expected, 2),
        total_collected_fees=round(total_collected, 2),
        total_pending_fees=round(total_pending, 2),
        defaulters_count=defaulters_count,
    )


def build_payment_receipt_pdf(
    db: Session,
    current_user: User,
    payment_id: int,
) -> tuple[bytes, str]:
    payment = (
        db.query(FeePayment)
        .options(
            joinedload(FeePayment.student).joinedload(Student.payments),
            joinedload(FeePayment.fee_plan),
        )
        .filter(FeePayment.id == payment_id)
        .first()
    )
    if not payment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment receipt not found.")

    student = payment.student
    if current_user.role == UserRole.STUDENT.value:
        if student.user_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    else:
        ensure_class_access(db, current_user, student.class_name)

    total_paid_to_date = float(sum((p.amount_paid for p in student.payments), Decimal("0.00")))
    total_fees = float(payment.fee_plan.total_fees)
    pending_balance = max(total_fees - total_paid_to_date, 0.0)
    coaching = db.query(CoachingSetting).first()

    pdf_bytes = generate_fee_receipt_pdf(
        payment=payment,
        student=student,
        fee_plan=payment.fee_plan,
        total_paid_to_date=total_paid_to_date,
        pending_balance=pending_balance,
        coaching=coaching,
    )
    return pdf_bytes, f"{payment.receipt_number}.pdf"
