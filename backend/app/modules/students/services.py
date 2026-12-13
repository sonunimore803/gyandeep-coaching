from datetime import datetime, timezone
from decimal import Decimal
import re

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from app.core.config import ALLOWED_CLASSES
from app.core.dependencies import ensure_class_access, get_scoped_classes
from app.core.security import hash_password
from app.core.storage import delete_uploaded_file, save_student_photo
from app.modules.students.models import ApprovalStatus, Student
from app.modules.students.schemas import (
    PublicRegistrationResponse,
    StudentListResponse,
    StudentOut,
    StudentUpdate,
)
from app.modules.users.models import TeacherClassAssignment, User, UserRole


def validate_and_normalize_whatsapp(raw: str) -> str:
    digits = re.sub(r"\D", "", (raw or "").strip())
    if len(digits) == 10:
        if digits[0] not in "6789":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Please enter a valid 10-digit Indian WhatsApp mobile number.",
            )
        return f"91{digits}"
    if 11 <= len(digits) <= 15:
        return digits
    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Parent WhatsApp number must be a valid 10-digit mobile number (or include country code).",
    )


def validate_class_name(class_name: str) -> str:
    if class_name not in ALLOWED_CLASSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Class must be one of: {', '.join(ALLOWED_CLASSES)}.",
        )
    return class_name


def generate_registration_no(db: Session) -> str:
    year = datetime.now(timezone.utc).year
    prefix = f"GYN-{year}-"
    last_student = (
        db.query(Student)
        .filter(Student.registration_no.like(f"{prefix}%"))
        .order_by(Student.id.desc())
        .first()
    )
    seq = 1
    if last_student:
        try:
            seq = int(last_student.registration_no.split("-")[-1]) + 1
        except ValueError:
            seq = (db.query(func.count(Student.id)).scalar() or 0) + 1
    while db.query(Student).filter(Student.registration_no == f"{prefix}{seq:03d}").first():
        seq += 1
    return f"{prefix}{seq:03d}"


def _class_teacher_lookup(db: Session) -> dict[str, str]:
    rows = (
        db.query(TeacherClassAssignment)
        .options(joinedload(TeacherClassAssignment.teacher))
        .all()
    )
    mapping: dict[str, str] = {}
    for row in rows:
        if row.teacher:
            prefix = f" ({row.teacher.title_prefix})" if row.teacher.title_prefix else ""
            mapping[row.class_name] = f"{row.teacher.full_name}{prefix}"
    return mapping


def serialize_student(
    student: Student,
    teacher_map: dict[str, str] | None = None,
) -> StudentOut:
    total_fees = float(student.fee_plan.total_fees) if student.fee_plan else 0.0
    total_paid = float(sum((p.amount_paid for p in student.payments), Decimal("0.00")))
    pending = max(total_fees - total_paid, 0.0) if student.fee_plan else 0.0
    class_teacher_name = teacher_map.get(student.class_name) if teacher_map else None

    return StudentOut(
        id=student.id,
        registration_no=student.registration_no,
        student_name=student.student_name,
        class_name=student.class_name,
        school_name=student.school_name,
        parent_name=student.parent_name,
        parent_whatsapp=student.parent_whatsapp,
        address=student.address,
        photo_url=student.photo_url,
        approval_status=student.approval_status,
        rejection_reason=student.rejection_reason,
        is_active=student.is_active,
        class_teacher_name=class_teacher_name,
        total_fees=round(total_fees, 2),
        total_paid=round(total_paid, 2),
        pending_fees=round(pending, 2),
        has_fee_plan=student.fee_plan is not None,
        created_at=student.created_at,
        updated_at=student.updated_at,
    )


def _create_student_user_account(
    db: Session,
    student_name: str,
    normalized_whatsapp: str,
    password: str,
) -> tuple[User, bool]:
    # Only attach phone to User if not already claimed (allows siblings with same parent WhatsApp)
    phone_taken = db.query(User).filter(User.phone == normalized_whatsapp).first() is not None
    user = User(
        full_name=student_name.strip(),
        email=None,
        phone=None if phone_taken else normalized_whatsapp,
        password_hash=hash_password(password),
        role=UserRole.STUDENT.value,
        is_active=True,
    )
    db.add(user)
    db.flush()
    return user, not phone_taken


async def register_student_public(
    db: Session,
    *,
    student_name: str,
    class_name: str,
    school_name: str,
    parent_name: str,
    parent_whatsapp: str,
    address: str,
    password: str | None = None,
    photo: UploadFile | None = None,
) -> PublicRegistrationResponse:
    validate_class_name(class_name)
    wa_number = validate_and_normalize_whatsapp(parent_whatsapp)

    if len(student_name.strip()) < 2:
        raise HTTPException(status_code=400, detail="Student name must be at least 2 characters.")
    if len(school_name.strip()) < 2:
        raise HTTPException(status_code=400, detail="School name must be at least 2 characters.")
    if len(parent_name.strip()) < 2:
        raise HTTPException(status_code=400, detail="Parent name must be at least 2 characters.")
    if len(address.strip()) < 3:
        raise HTTPException(status_code=400, detail="Address must be at least 3 characters.")

    portal_password = (password or "gyandeep123").strip()
    if len(portal_password) < 6:
        raise HTTPException(status_code=400, detail="Portal password must be at least 6 characters.")

    photo_url = await save_student_photo(photo) if photo and photo.filename else None
    reg_no = generate_registration_no(db)
    user, phone_linked = _create_student_user_account(db, student_name, wa_number, portal_password)

    student = Student(
        user_id=user.id,
        registration_no=reg_no,
        student_name=student_name.strip(),
        class_name=class_name,
        school_name=school_name.strip(),
        parent_name=parent_name.strip(),
        parent_whatsapp=wa_number,
        address=address.strip(),
        photo_url=photo_url,
        approval_status=ApprovalStatus.APPROVED.value,
        approved_at=datetime.now(timezone.utc),
        is_active=True,
    )
    db.add(student)
    db.commit()
    db.refresh(student)

    hint = (
        f"You can log in immediately using Registration ID '{reg_no}' or WhatsApp '{wa_number}'."
        if phone_linked
        else f"You can log in immediately using Registration ID '{reg_no}'."
    )
    return PublicRegistrationResponse(
        message="Registration complete! Your Student Portal account is active immediately for Notes, MCQ Tests, and Results.",
        registration_no=reg_no,
        student_name=student.student_name,
        class_name=student.class_name,
        approval_status=student.approval_status,
        login_hint=hint,
    )


async def create_student_by_admin(
    db: Session,
    current_user: User,
    *,
    student_name: str,
    class_name: str,
    school_name: str,
    parent_name: str,
    parent_whatsapp: str,
    address: str,
    password: str | None = None,
    photo: UploadFile | None = None,
) -> StudentOut:
    validate_class_name(class_name)
    ensure_class_access(db, current_user, class_name)
    wa_number = validate_and_normalize_whatsapp(parent_whatsapp)

    portal_password = (password or "gyandeep123").strip()
    if len(portal_password) < 6:
        raise HTTPException(status_code=400, detail="Portal password must be at least 6 characters.")

    photo_url = await save_student_photo(photo) if photo and photo.filename else None
    reg_no = generate_registration_no(db)
    user, _ = _create_student_user_account(db, student_name, wa_number, portal_password)

    student = Student(
        user_id=user.id,
        registration_no=reg_no,
        student_name=student_name.strip(),
        class_name=class_name,
        school_name=school_name.strip(),
        parent_name=parent_name.strip(),
        parent_whatsapp=wa_number,
        address=address.strip(),
        photo_url=photo_url,
        approval_status=ApprovalStatus.APPROVED.value,
        approved_by=current_user.id,
        approved_at=datetime.now(timezone.utc),
        is_active=True,
    )
    db.add(student)
    db.commit()
    db.refresh(student)
    teacher_map = _class_teacher_lookup(db)
    return serialize_student(student, teacher_map)


def list_students(
    db: Session,
    current_user: User,
    *,
    class_name: str | None = None,
    approval_status: str | None = None,
    is_active: bool | None = None,
    search: str | None = None,
) -> StudentListResponse:
    scoped_classes = get_scoped_classes(db, current_user)

    if class_name:
        validate_class_name(class_name)
        if scoped_classes is not None and class_name not in scoped_classes:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied: Class {class_name} is not assigned to you.",
            )

    base_query = db.query(Student).options(
        joinedload(Student.fee_plan),
        joinedload(Student.payments),
    )

    if scoped_classes is not None:
        if not scoped_classes:
            return StudentListResponse(
                items=[],
                total=0,
                pending_count=0,
                approved_count=0,
                rejected_count=0,
            )
        base_query = base_query.filter(Student.class_name.in_(scoped_classes))

    if class_name:
        base_query = base_query.filter(Student.class_name == class_name)

    # Counts within current class scope before status filter
    scope_students = base_query.all()
    pending_count = sum(1 for s in scope_students if s.approval_status == ApprovalStatus.PENDING.value)
    approved_count = sum(1 for s in scope_students if s.approval_status == ApprovalStatus.APPROVED.value)
    rejected_count = sum(1 for s in scope_students if s.approval_status == ApprovalStatus.REJECTED.value)

    filtered = scope_students
    if approval_status:
        filtered = [s for s in filtered if s.approval_status == approval_status]
    if is_active is not None:
        filtered = [s for s in filtered if s.is_active == is_active]
    if search and search.strip():
        q = search.strip().lower()
        filtered = [
            s
            for s in filtered
            if q in s.student_name.lower()
            or q in s.parent_name.lower()
            or q in s.registration_no.lower()
            or q in s.parent_whatsapp.lower()
            or q in s.school_name.lower()
        ]

    # Sort pending first, then newest first
    filtered.sort(
        key=lambda s: (
            0 if s.approval_status == ApprovalStatus.PENDING.value else 1,
            -s.id,
        )
    )
    teacher_map = _class_teacher_lookup(db)
    items = [serialize_student(s, teacher_map) for s in filtered]
    return StudentListResponse(
        items=items,
        total=len(items),
        pending_count=pending_count,
        approved_count=approved_count,
        rejected_count=rejected_count,
    )


def get_student_for_user(db: Session, current_user: User, student_id: int) -> Student:
    student = (
        db.query(Student)
        .options(joinedload(Student.fee_plan), joinedload(Student.payments))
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


def update_student(
    db: Session,
    current_user: User,
    student_id: int,
    payload: StudentUpdate,
) -> StudentOut:
    student = get_student_for_user(db, current_user, student_id)

    if payload.class_name is not None and payload.class_name != student.class_name:
        validate_class_name(payload.class_name)
        ensure_class_access(db, current_user, payload.class_name)
        student.class_name = payload.class_name

    if payload.student_name is not None:
        student.student_name = payload.student_name.strip()
        if student.user:
            student.user.full_name = student.student_name
            db.add(student.user)

    if payload.school_name is not None:
        student.school_name = payload.school_name.strip()
    if payload.parent_name is not None:
        student.parent_name = payload.parent_name.strip()
    if payload.parent_whatsapp is not None:
        student.parent_whatsapp = validate_and_normalize_whatsapp(payload.parent_whatsapp)
    if payload.address is not None:
        student.address = payload.address.strip()

    db.add(student)
    db.commit()
    db.refresh(student)
    return serialize_student(student, _class_teacher_lookup(db))


async def update_student_photo(
    db: Session,
    current_user: User,
    student_id: int,
    photo: UploadFile,
) -> StudentOut:
    student = get_student_for_user(db, current_user, student_id)
    new_url = await save_student_photo(photo)
    old_url = student.photo_url
    student.photo_url = new_url
    db.add(student)
    db.commit()
    db.refresh(student)
    if old_url:
        delete_uploaded_file(old_url)
    return serialize_student(student, _class_teacher_lookup(db))


def set_student_approval(
    db: Session,
    current_user: User,
    student_id: int,
    approval_status: str,
    rejection_reason: str | None = None,
) -> StudentOut:
    student = get_student_for_user(db, current_user, student_id)
    student.approval_status = approval_status
    if approval_status == ApprovalStatus.APPROVED.value:
        student.approved_by = current_user.id
        student.approved_at = datetime.now(timezone.utc)
        student.rejection_reason = None
    elif approval_status == ApprovalStatus.REJECTED.value:
        student.rejection_reason = (rejection_reason or "").strip() or None
    else:
        student.rejection_reason = None

    db.add(student)
    db.commit()
    db.refresh(student)
    return serialize_student(student, _class_teacher_lookup(db))


def set_student_active_status(
    db: Session,
    current_user: User,
    student_id: int,
    is_active: bool,
) -> StudentOut:
    student = get_student_for_user(db, current_user, student_id)
    student.is_active = is_active
    if student.user:
        student.user.is_active = is_active
        db.add(student.user)
    db.add(student)
    db.commit()
    db.refresh(student)
    return serialize_student(student, _class_teacher_lookup(db))
