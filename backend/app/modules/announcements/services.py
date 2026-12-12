from fastapi import HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.core.dependencies import ensure_class_access, get_scoped_classes
from app.modules.announcements.models import Announcement
from app.modules.announcements.schemas import AnnouncementCreate, AnnouncementOut
from app.modules.students.services import validate_class_name
from app.modules.users.models import User, UserRole


def _serialize_announcement(row: Announcement) -> AnnouncementOut:
    author_name = "Gyandeep Office"
    author_role = "super_admin"
    if row.author:
        suffix = f" ({row.author.title_prefix})" if row.author.title_prefix else ""
        author_name = f"{row.author.full_name}{suffix}"
        author_role = row.author.role
    return AnnouncementOut(
        id=row.id,
        title=row.title,
        body=row.body,
        target_class=row.target_class,
        priority=row.priority,
        author_name=author_name,
        author_role=author_role,
        created_at=row.created_at,
    )


def list_announcements(
    db: Session,
    current_user: User,
    target_class: str | None = None,
) -> list[AnnouncementOut]:
    query = db.query(Announcement).options(joinedload(Announcement.author))

    if current_user.role == UserRole.STUDENT.value:
        if not current_user.student_profile:
            return []
        student_cls = current_user.student_profile.class_name
        query = query.filter(
            or_(
                Announcement.target_class.is_(None),
                Announcement.target_class == student_cls,
            )
        )
    elif current_user.role == UserRole.TEACHER.value:
        scoped = get_scoped_classes(db, current_user) or []
        if target_class:
            validate_class_name(target_class)
            ensure_class_access(db, current_user, target_class)
            query = query.filter(Announcement.target_class == target_class)
        else:
            if scoped:
                query = query.filter(
                    or_(
                        Announcement.target_class.is_(None),
                        Announcement.target_class.in_(scoped),
                    )
                )
            else:
                query = query.filter(Announcement.target_class.is_(None))
    else:
        if target_class:
            validate_class_name(target_class)
            query = query.filter(Announcement.target_class == target_class)

    rows = query.order_by(Announcement.created_at.desc(), Announcement.id.desc()).all()
    return [_serialize_announcement(r) for r in rows]


def create_announcement(
    db: Session,
    current_user: User,
    payload: AnnouncementCreate,
) -> AnnouncementOut:
    if current_user.role == UserRole.TEACHER.value:
        if not payload.target_class:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Teachers can post announcements only to their assigned class, not to all classes.",
            )
        validate_class_name(payload.target_class)
        ensure_class_access(db, current_user, payload.target_class)
    elif payload.target_class is not None:
        validate_class_name(payload.target_class)

    row = Announcement(
        title=payload.title.strip(),
        body=payload.body.strip(),
        target_class=payload.target_class,
        priority=payload.priority,
        created_by=current_user.id,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    row = (
        db.query(Announcement)
        .options(joinedload(Announcement.author))
        .filter(Announcement.id == row.id)
        .first()
    )
    return _serialize_announcement(row)


def delete_announcement(
    db: Session,
    current_user: User,
    announcement_id: int,
) -> None:
    row = db.get(Announcement, announcement_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Announcement not found.")

    if current_user.role == UserRole.TEACHER.value:
        if not row.target_class:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only Super Admin can delete global announcements.",
            )
        ensure_class_access(db, current_user, row.target_class)

    db.delete(row)
    db.commit()
