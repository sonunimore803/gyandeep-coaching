from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_roles
from app.modules.settings.models import CoachingSetting
from app.modules.settings.schemas import CoachingSettingOut, CoachingSettingUpdate
from app.modules.users.models import User, UserRole

router = APIRouter(prefix="/settings", tags=["Settings"])


def _get_or_create_setting(db: Session) -> CoachingSetting:
    setting = db.query(CoachingSetting).first()
    if not setting:
        setting = CoachingSetting()
        db.add(setting)
        db.commit()
        db.refresh(setting)
    return setting


@router.get("/public", response_model=CoachingSettingOut)
def read_public_settings(db: Session = Depends(get_db)):
    setting = _get_or_create_setting(db)
    return CoachingSettingOut(
        coaching_name=setting.coaching_name,
        tagline=setting.tagline,
        phone=setting.phone,
        whatsapp_number=setting.whatsapp_number,
        email=setting.email,
        address=setting.address,
        academic_year=setting.academic_year,
        updated_at=setting.updated_at,
    )


@router.put("", response_model=CoachingSettingOut)
def update_settings(
    payload: CoachingSettingUpdate,
    _current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db),
):
    setting = _get_or_create_setting(db)
    setting.coaching_name = payload.coaching_name.strip()
    setting.tagline = payload.tagline.strip()
    setting.phone = payload.phone.strip()
    setting.whatsapp_number = "".join(ch for ch in payload.whatsapp_number if ch.isdigit())
    setting.email = str(payload.email).lower().strip()
    setting.address = payload.address.strip()
    setting.academic_year = payload.academic_year.strip()
    db.add(setting)
    db.commit()
    db.refresh(setting)
    return CoachingSettingOut(
        coaching_name=setting.coaching_name,
        tagline=setting.tagline,
        phone=setting.phone,
        whatsapp_number=setting.whatsapp_number,
        email=setting.email,
        address=setting.address,
        academic_year=setting.academic_year,
        updated_at=setting.updated_at,
    )
