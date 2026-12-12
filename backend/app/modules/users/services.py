from datetime import datetime, timezone
import re

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import ALLOWED_CLASSES
from app.core.dependencies import get_teacher_assigned_classes
from app.core.security import hash_password
from app.modules.students.models import ApprovalStatus, Student
from app.modules.users.models import TeacherClassAssignment, User, UserRole
from app.modules.users.schemas import (
    ClassAssignmentEntry,
    ClassMapUpdateItem,
    TeacherCreate,
    TeacherOut,
    TeacherUpdate,
)


def _normalize_phone(phone: str) -> str:
    digits = re.sub(r"\D", "", phone.strip())
    if len(digits) < 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Phone number must contain at least 10 digits.",
        )
    if len(digits) == 10:
        return f"91{digits}"
    return digits


def _serialize_teacher(db: Session, teacher: User) -> TeacherOut:
    assigned = get_teacher_assigned_classes(db, teacher.id)
    student_count = 0
    if assigned:
        student_count = (
            db.query(func.count(Student.id))
            .filter(
                Student.class_name.in_(assigned),
                Student.approval_status == ApprovalStatus.APPROVED.value,
                Student.is_active.is_(True),
            )
            .scalar()
            or 0
        )
    return TeacherOut(
        id=teacher.id,
        full_name=teacher.full_name,
        email=teacher.email,
        phone=teacher.phone,
        role=teacher.role,
        title_prefix=teacher.title_prefix,
        is_active=teacher.is_active,
        assigned_classes=assigned,
        student_count=student_count,
        created_at=teacher.created_at,
    )


def list_teachers(db: Session) -> list[TeacherOut]:
    teachers = (
        db.query(User)
        .filter(User.role == UserRole.TEACHER.value)
        .order_by(User.created_at.asc())
        .all()
    )
    return [_serialize_teacher(db, t) for t in teachers]


def _apply_teacher_classes(
    db: Session,
    teacher_id: int,
    desired_classes: list[str],
    assigned_by_id: int,
    reassign_conflicts: bool,
) -> None:
    desired_set = set(desired_classes)
    existing_for_teacher = (
        db.query(TeacherClassAssignment)
        .filter(TeacherClassAssignment.teacher_id == teacher_id)
        .all()
    )
    for row in existing_for_teacher:
        if row.class_name not in desired_set:
            db.delete(row)
    db.flush()

    for cls_name in ALLOWED_CLASSES:
        if cls_name not in desired_set:
            continue
        existing_cls = (
            db.query(TeacherClassAssignment)
            .filter(TeacherClassAssignment.class_name == cls_name)
            .first()
        )
        if existing_cls:
            if existing_cls.teacher_id == teacher_id:
                continue
            if not reassign_conflicts:
                other = db.get(User, existing_cls.teacher_id)
                other_name = other.full_name if other else "another teacher"
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Class {cls_name} is already assigned to {other_name}. Each class can have only one teacher.",
                )
            existing_cls.teacher_id = teacher_id
            existing_cls.assigned_by = assigned_by_id
            existing_cls.assigned_at = datetime.now(timezone.utc)
            db.add(existing_cls)
        else:
            db.add(
                TeacherClassAssignment(
                    class_name=cls_name,
                    teacher_id=teacher_id,
                    assigned_by=assigned_by_id,
                )
            )


def create_teacher(db: Session, payload: TeacherCreate, created_by_id: int) -> TeacherOut:
    email_lower = payload.email.lower().strip()
    phone_norm = _normalize_phone(payload.phone)

    if db.query(User).filter(func.lower(User.email) == email_lower).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with this email already exists.",
        )
    if db.query(User).filter(User.phone == phone_norm).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with this phone number already exists.",
        )

    teacher = User(
        full_name=payload.full_name.strip(),
        email=email_lower,
        phone=phone_norm,
        password_hash=hash_password(payload.password),
        role=UserRole.TEACHER.value,
        title_prefix=payload.title_prefix,
        is_active=True,
    )
    db.add(teacher)
    db.flush()

    if payload.assigned_classes:
        _apply_teacher_classes(
            db=db,
            teacher_id=teacher.id,
            desired_classes=list(payload.assigned_classes),
            assigned_by_id=created_by_id,
            reassign_conflicts=payload.reassign_conflicts,
        )

    db.commit()
    db.refresh(teacher)
    return _serialize_teacher(db, teacher)


def update_teacher(
    db: Session,
    teacher_id: int,
    payload: TeacherUpdate,
    updated_by_id: int,
) -> TeacherOut:
    teacher = db.get(User, teacher_id)
    if not teacher or teacher.role != UserRole.TEACHER.value:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Teacher not found.")

    if payload.email is not None:
        email_lower = payload.email.lower().strip()
        conflict = (
            db.query(User)
            .filter(func.lower(User.email) == email_lower, User.id != teacher_id)
            .first()
        )
        if conflict:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already in use.")
        teacher.email = email_lower

    if payload.phone is not None:
        phone_norm = _normalize_phone(payload.phone)
        conflict = db.query(User).filter(User.phone == phone_norm, User.id != teacher_id).first()
        if conflict:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Phone is already in use.")
        teacher.phone = phone_norm

    if payload.full_name is not None:
        teacher.full_name = payload.full_name.strip()
    if payload.title_prefix is not None:
        teacher.title_prefix = payload.title_prefix
    if payload.is_active is not None:
        teacher.is_active = payload.is_active
    if payload.password is not None:
        teacher.password_hash = hash_password(payload.password)

    if payload.assigned_classes is not None:
        _apply_teacher_classes(
            db=db,
            teacher_id=teacher.id,
            desired_classes=list(payload.assigned_classes),
            assigned_by_id=updated_by_id,
            reassign_conflicts=payload.reassign_conflicts,
        )

    db.add(teacher)
    db.commit()
    db.refresh(teacher)
    return _serialize_teacher(db, teacher)


def get_class_map(db: Session) -> list[ClassAssignmentEntry]:
    assignments = db.query(TeacherClassAssignment).all()
    by_class = {row.class_name: row for row in assignments}

    result: list[ClassAssignmentEntry] = []
    for cls_name in ALLOWED_CLASSES:
        row = by_class.get(cls_name)
        if row and row.teacher:
            result.append(
                ClassAssignmentEntry(
                    class_name=cls_name,  # type: ignore[arg-type]
                    teacher_id=row.teacher_id,
                    teacher_name=row.teacher.full_name,
                    title_prefix=row.teacher.title_prefix,
                )
            )
        else:
            result.append(ClassAssignmentEntry(class_name=cls_name))  # type: ignore[arg-type]
    return result


def update_class_map(
    db: Session,
    items: list[ClassMapUpdateItem],
    assigned_by_id: int,
) -> list[ClassAssignmentEntry]:
    for item in items:
        existing = (
            db.query(TeacherClassAssignment)
            .filter(TeacherClassAssignment.class_name == item.class_name)
            .first()
        )
        if item.teacher_id is None:
            if existing:
                db.delete(existing)
            continue

        teacher = db.get(User, item.teacher_id)
        if not teacher or teacher.role != UserRole.TEACHER.value:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Teacher ID {item.teacher_id} not found.",
            )
        if existing:
            existing.teacher_id = teacher.id
            existing.assigned_by = assigned_by_id
            existing.assigned_at = datetime.now(timezone.utc)
            db.add(existing)
        else:
            db.add(
                TeacherClassAssignment(
                    class_name=item.class_name,
                    teacher_id=teacher.id,
                    assigned_by=assigned_by_id,
                )
            )

    db.commit()
    return get_class_map(db)


def delete_teacher(db: Session, teacher_id: int) -> None:
    teacher = db.get(User, teacher_id)
    if not teacher or teacher.role != UserRole.TEACHER.value:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Teacher not found.")

    from app.modules.auth.models import RefreshToken

    db.query(RefreshToken).filter(RefreshToken.user_id == teacher_id).delete()
    db.query(TeacherClassAssignment).filter(TeacherClassAssignment.teacher_id == teacher_id).delete()
    db.delete(teacher)
    db.commit()
