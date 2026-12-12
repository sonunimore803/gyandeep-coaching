from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import ALLOWED_CLASSES
from app.core.database import get_db
from app.core.security import decode_access_token
from app.modules.students.models import ApprovalStatus
from app.modules.users.models import TeacherClassAssignment, User, UserRole

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided.",
        )

    payload = decode_access_token(credentials.credentials)
    user_id_raw = payload.get("sub")
    if not user_id_raw:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token payload.")

    try:
        user_id = int(user_id_raw)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid user identifier.")

    user = db.get(User, user_id)
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account is inactive or no longer exists.",
        )

    if user.role == UserRole.STUDENT.value and user.student_profile:
        if not user.student_profile.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Student account is deactivated. Contact Gyandeep Coaching office.",
            )
        if user.student_profile.approval_status != ApprovalStatus.APPROVED.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Student registration is currently '{user.student_profile.approval_status}'.",
            )

    return user


def require_roles(*roles: UserRole):
    allowed = {role.value for role in roles}

    def _checker(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to perform this action.",
            )
        return current_user

    return _checker


def get_teacher_assigned_classes(db: Session, teacher_id: int) -> list[str]:
    rows = (
        db.query(TeacherClassAssignment.class_name)
        .filter(TeacherClassAssignment.teacher_id == teacher_id)
        .all()
    )
    assigned = {row[0] for row in rows}
    return [cls for cls in ALLOWED_CLASSES if cls in assigned]


def get_scoped_classes(db: Session, user: User) -> list[str] | None:
    """Return None for super_admin (all classes) or list of assigned classes for teacher."""
    if user.role == UserRole.SUPER_ADMIN.value:
        return None
    if user.role == UserRole.TEACHER.value:
        return get_teacher_assigned_classes(db, user.id)
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Access denied.",
    )


def ensure_class_access(db: Session, user: User, class_name: str) -> None:
    if user.role == UserRole.SUPER_ADMIN.value:
        return
    if user.role == UserRole.TEACHER.value:
        assigned = get_teacher_assigned_classes(db, user.id)
        if class_name in assigned:
            return
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Access denied: Class {class_name} is not assigned to your teacher account.",
        )
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
