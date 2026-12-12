from datetime import datetime, timezone
import re

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.dependencies import get_teacher_assigned_classes
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_refresh_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.modules.auth.models import RefreshToken
from app.modules.auth.schemas import TokenResponse, UserSummary
from app.modules.students.models import ApprovalStatus, Student
from app.modules.users.models import User, UserRole


def normalize_phone_digits(raw: str) -> str:
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 10:
        return f"91{digits}"
    return digits


def build_user_summary(db: Session, user: User) -> UserSummary:
    assigned_classes: list[str] = []
    if user.role == UserRole.TEACHER.value:
        assigned_classes = get_teacher_assigned_classes(db, user.id)

    student_id = None
    registration_no = None
    class_name = None
    if user.role == UserRole.STUDENT.value and user.student_profile:
        student_id = user.student_profile.id
        registration_no = user.student_profile.registration_no
        class_name = user.student_profile.class_name

    return UserSummary(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        phone=user.phone,
        role=user.role,
        title_prefix=user.title_prefix,
        is_active=user.is_active,
        assigned_classes=assigned_classes,
        student_id=student_id,
        registration_no=registration_no,
        class_name=class_name,
    )


def _find_user_by_identifier(db: Session, identifier: str) -> User | None:
    cleaned = identifier.strip()
    if "@" in cleaned:
        user = db.query(User).filter(func.lower(User.email) == cleaned.lower()).first()
        if user:
            return user

    # Check by Student Registration No (e.g., GYN-2026-001)
    student = (
        db.query(Student)
        .filter(func.lower(Student.registration_no) == cleaned.lower())
        .first()
    )
    if student and student.user_id:
        return db.get(User, student.user_id)

    # Check by normalized phone or raw 10-digit phone
    digits = re.sub(r"\D", "", cleaned)
    if digits:
        candidates = {digits}
        if len(digits) == 10:
            candidates.add(f"91{digits}")
        elif len(digits) == 12 and digits.startswith("91"):
            candidates.add(digits[2:])
        user = db.query(User).filter(User.phone.in_(list(candidates))).first()
        if user:
            return user

        student_by_wa = db.query(Student).filter(Student.parent_whatsapp.in_(list(candidates))).first()
        if student_by_wa and student_by_wa.user_id:
            return db.get(User, student_by_wa.user_id)

    return None


def authenticate_user(
    db: Session,
    identifier: str,
    password: str,
    portal_type: str = "any",
) -> TokenResponse:
    user = _find_user_by_identifier(db, identifier)
    if not user or not verify_password(password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials. Check your ID/Email/Phone and password.",
        )

    if portal_type == "staff" and user.role == UserRole.STUDENT.value:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This is a Student/Parent account. Please use the Student / Parent Login tab.",
        )
    if portal_type == "student" and user.role in (UserRole.SUPER_ADMIN.value, UserRole.TEACHER.value):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This is an Admin/Teacher account. Please use the Admin / Teacher Login tab.",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is deactivated. Please contact the Super Admin.",
        )

    if user.role == UserRole.STUDENT.value and user.student_profile:
        student = user.student_profile
        if student.approval_status == ApprovalStatus.PENDING.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your admission is still pending admin approval. Please wait for confirmation.",
            )
        if student.approval_status == ApprovalStatus.REJECTED.value:
            reason = f" Reason: {student.rejection_reason}" if student.rejection_reason else ""
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Your registration was not approved.{reason}",
            )
        if not student.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your student profile is currently inactive.",
            )

    return issue_tokens_for_user(db, user)


def issue_tokens_for_user(db: Session, user: User) -> TokenResponse:
    access_token = create_access_token(user.id, user.role)
    refresh_token, expires_at = create_refresh_token(user.id, user.role)

    db_token = RefreshToken(
        user_id=user.id,
        token_hash=hash_token(refresh_token),
        expires_at=expires_at,
        revoked=False,
    )
    db.add(db_token)
    db.commit()

    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=build_user_summary(db, user),
    )


def rotate_refresh_token(db: Session, raw_refresh_token: str) -> TokenResponse:
    payload = decode_refresh_token(raw_refresh_token)
    token_digest = hash_token(raw_refresh_token)
    stored = db.query(RefreshToken).filter(RefreshToken.token_hash == token_digest).first()

    if not stored or stored.revoked:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token has been revoked or is invalid.",
        )

    expires_at = stored.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= datetime.now(timezone.utc):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token expired. Please login again.",
        )

    user = db.get(User, int(payload["sub"]))
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account is inactive.",
        )

    stored.revoked = True
    db.add(stored)
    db.commit()

    return issue_tokens_for_user(db, user)


def revoke_refresh_token(db: Session, user: User, raw_refresh_token: str | None) -> None:
    if raw_refresh_token:
        digest = hash_token(raw_refresh_token)
        stored = (
            db.query(RefreshToken)
            .filter(RefreshToken.token_hash == digest, RefreshToken.user_id == user.id)
            .first()
        )
        if stored:
            stored.revoked = True
            db.add(stored)
    else:
        (
            db.query(RefreshToken)
            .filter(RefreshToken.user_id == user.id, RefreshToken.revoked.is_(False))
            .update({"revoked": True})
        )
    db.commit()


def change_user_password(db: Session, user: User, current_password: str, new_password: str) -> None:
    if not verify_password(current_password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )
    if current_password == new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from current password.",
        )
    user.password_hash = hash_password(new_password)
    db.add(user)
    db.commit()
    db.refresh(user)


def update_user_profile(
    db: Session,
    user: User,
    *,
    full_name: str,
    email: str | None,
    phone: str | None,
) -> UserSummary:
    if email is not None:
        email_clean = email.strip().lower()
        conflict = (
            db.query(User)
            .filter(func.lower(User.email) == email_clean, User.id != user.id)
            .first()
        )
        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This email is already registered with another user.",
            )
        user.email = email_clean

    if phone is not None:
        phone_digits = re.sub(r"\D", "", phone.strip())
        if len(phone_digits) < 10:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Phone number must contain at least 10 digits.",
            )
        if len(phone_digits) == 10:
            phone_digits = f"91{phone_digits}"
        conflict = (
            db.query(User)
            .filter(User.phone == phone_digits, User.id != user.id)
            .first()
        )
        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This phone number is already registered with another user.",
            )
        user.phone = phone_digits

    user.full_name = full_name.strip()
    db.add(user)
    db.commit()
    db.refresh(user)
    return build_user_summary(db, user)
