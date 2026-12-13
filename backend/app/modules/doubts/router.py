from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_roles
from app.modules.doubts.schemas import DoubtAnswerRequest, DoubtCreateRequest, DoubtOut
from app.modules.doubts.services import answer_doubt, create_doubt, list_doubts
from app.modules.users.models import User, UserRole

router = APIRouter(prefix="/doubts", tags=["Doubts & Q&A Forum"])


@router.post("", response_model=DoubtOut, status_code=status.HTTP_201_CREATED)
def post_doubt(
    payload: DoubtCreateRequest,
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    return create_doubt(db, current_user, payload)


@router.get("", response_model=list[DoubtOut])
def read_doubts(
    class_name: str | None = Query(None),
    subject: str | None = Query(None),
    status_filter: str | None = Query(None),
    mine_only: bool = Query(False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list_doubts(
        db,
        current_user,
        class_name=class_name,
        subject=subject,
        status_filter=status_filter,
        mine_only=mine_only,
    )


@router.patch("/{doubt_id}/answer", response_model=DoubtOut)
def reply_to_doubt(
    doubt_id: int,
    payload: DoubtAnswerRequest,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return answer_doubt(db, current_user, doubt_id, payload)
