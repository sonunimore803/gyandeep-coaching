from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.dependencies import ensure_class_access, get_scoped_classes
from app.modules.doubts.models import Doubt
from app.modules.doubts.schemas import DoubtAnswerRequest, DoubtCreateRequest, DoubtOut
from app.modules.students.services import validate_class_name
from app.modules.users.models import User, UserRole


def _serialize_doubt(row: Doubt) -> DoubtOut:
    return DoubtOut(
        id=row.id,
        student_id=row.student_id,
        student_name=row.student_name,
        class_name=row.class_name,
        subject=row.subject,
        question_text=row.question_text,
        answer_text=row.answer_text,
        answered_by_name=row.answered_by_name,
        status=row.status,
        created_at=row.created_at,
        answered_at=row.answered_at,
    )


def create_doubt(
    db: Session,
    current_user: User,
    payload: DoubtCreateRequest,
) -> DoubtOut:
    if current_user.role != UserRole.STUDENT.value or not current_user.student_profile:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only students can post questions/doubts.",
        )

    student = current_user.student_profile
    doubt = Doubt(
        student_id=student.id,
        student_name=student.student_name,
        class_name=student.class_name,
        subject=payload.subject.strip(),
        question_text=payload.question_text.strip(),
        status="open",
    )
    db.add(doubt)
    db.commit()
    db.refresh(doubt)
    return _serialize_doubt(doubt)


def list_doubts(
    db: Session,
    current_user: User,
    *,
    class_name: str | None = None,
    subject: str | None = None,
    status_filter: str | None = None,
    mine_only: bool = False,
) -> list[DoubtOut]:
    query = db.query(Doubt)

    if current_user.role == UserRole.STUDENT.value:
        if not current_user.student_profile:
            return []
        student = current_user.student_profile
        if class_name and class_name != student.class_name:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Students can view doubts only for their own class.",
            )
        query = query.filter(Doubt.class_name == student.class_name)
        if mine_only:
            query = query.filter(Doubt.student_id == student.id)
    else:
        scoped = get_scoped_classes(db, current_user)
        if class_name:
            validate_class_name(class_name)
            ensure_class_access(db, current_user, class_name)
            query = query.filter(Doubt.class_name == class_name)
        elif scoped is not None:
            if not scoped:
                return []
            query = query.filter(Doubt.class_name.in_(scoped))

    if status_filter in ("open", "answered"):
        query = query.filter(Doubt.status == status_filter)

    rows = query.order_by(
        # Show open doubts first for staff, newest first overall
        Doubt.status.desc() if current_user.role != UserRole.STUDENT.value else Doubt.id.desc(),
        Doubt.created_at.desc(),
        Doubt.id.desc(),
    ).all()

    if subject and subject.strip():
        subj_q = subject.strip().lower()
        rows = [r for r in rows if r.subject.lower() == subj_q]

    return [_serialize_doubt(r) for r in rows]


def answer_doubt(
    db: Session,
    current_user: User,
    doubt_id: int,
    payload: DoubtAnswerRequest,
) -> DoubtOut:
    doubt = db.get(Doubt, doubt_id)
    if not doubt:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Doubt not found.")

    ensure_class_access(db, current_user, doubt.class_name)

    suffix = f" ({current_user.title_prefix})" if current_user.title_prefix else ""
    doubt.answer_text = payload.answer_text.strip()
    doubt.answered_by_id = current_user.id
    doubt.answered_by_name = f"{current_user.full_name}{suffix}"
    doubt.status = "answered"
    doubt.answered_at = datetime.now(timezone.utc)

    db.add(doubt)
    db.commit()
    db.refresh(doubt)
    return _serialize_doubt(doubt)
