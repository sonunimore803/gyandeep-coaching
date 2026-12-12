from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_roles
from app.modules.announcements.schemas import AnnouncementCreate, AnnouncementOut
from app.modules.announcements.services import (
    create_announcement,
    delete_announcement,
    list_announcements,
)
from app.modules.users.models import User, UserRole

router = APIRouter(prefix="/announcements", tags=["Announcements"])


@router.get("", response_model=list[AnnouncementOut])
def read_announcements(
    target_class: str | None = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list_announcements(db, current_user, target_class=target_class)


@router.post("", response_model=AnnouncementOut, status_code=status.HTTP_201_CREATED)
def post_announcement(
    payload: AnnouncementCreate,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return create_announcement(db, current_user, payload)


@router.delete("/{announcement_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_announcement(
    announcement_id: int,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    delete_announcement(db, current_user, announcement_id)
