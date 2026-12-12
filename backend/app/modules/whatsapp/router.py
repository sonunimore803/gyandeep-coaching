from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.dependencies import require_roles
from app.modules.users.models import User, UserRole
from app.modules.whatsapp.schemas import (
    WhatsAppBulkSendRequest,
    WhatsAppBulkSendResponse,
    WhatsAppGenerateLinkRequest,
    WhatsAppGeneratedLinkOut,
    WhatsAppLogOut,
    WhatsAppStatusOut,
    WhatsAppTemplateOut,
    WhatsAppTemplateUpdateRequest,
)
from app.modules.whatsapp.services import (
    dispatch_bulk_whatsapp,
    generate_student_whatsapp_link,
    get_whatsapp_status,
    list_templates,
    list_whatsapp_logs,
    process_meta_webhook_statuses,
    update_template,
)

router = APIRouter(prefix="/whatsapp", tags=["WhatsApp Integration"])


@router.get("/status", response_model=WhatsAppStatusOut)
def read_whatsapp_status(
    _current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
):
    return get_whatsapp_status()


@router.get("/templates", response_model=list[WhatsAppTemplateOut])
def read_templates(
    _current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return list_templates(db)


@router.put("/templates/{key}", response_model=WhatsAppTemplateOut)
def edit_template(
    key: str,
    payload: WhatsAppTemplateUpdateRequest,
    _current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return update_template(db, key, payload)


@router.post("/generate-link", response_model=WhatsAppGeneratedLinkOut)
def build_wa_link(
    payload: WhatsAppGenerateLinkRequest,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return generate_student_whatsapp_link(db, current_user, payload)


@router.post("/send-bulk", response_model=WhatsAppBulkSendResponse)
def send_bulk_whatsapp(
    payload: WhatsAppBulkSendRequest,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return dispatch_bulk_whatsapp(db, current_user, payload)


@router.get("/logs", response_model=list[WhatsAppLogOut])
def read_whatsapp_logs(
    class_name: str | None = Query(None),
    status_filter: str | None = Query(None),
    limit: int = Query(100, ge=1, le=300),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return list_whatsapp_logs(
        db,
        current_user,
        class_name=class_name,
        status_filter=status_filter,
        limit=limit,
    )


@router.get("/webhook")
def verify_meta_webhook(
    hub_mode: str | None = Query(None, alias="hub.mode"),
    hub_verify_token: str | None = Query(None, alias="hub.verify_token"),
    hub_challenge: str | None = Query(None, alias="hub.challenge"),
):
    if (
        hub_mode == "subscribe"
        and settings.WHATSAPP_VERIFY_TOKEN
        and hub_verify_token == settings.WHATSAPP_VERIFY_TOKEN
    ):
        return Response(content=hub_challenge or "", media_type="text/plain")
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Webhook verification failed.")


@router.post("/webhook")
async def receive_meta_webhook(request: Request, db: Session = Depends(get_db)):
    payload = await request.json()
    updated = process_meta_webhook_statuses(db, payload)
    return {"status": "ok", "updated_logs": updated}
