from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_roles
from app.modules.dashboard.schemas import DashboardSummaryOut
from app.modules.dashboard.services import get_dashboard_summary
from app.modules.users.models import User, UserRole

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/summary", response_model=DashboardSummaryOut)
def read_dashboard_summary(
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return get_dashboard_summary(db, current_user)
