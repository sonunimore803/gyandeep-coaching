from decimal import Decimal
import re

from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.dependencies import ensure_class_access, get_scoped_classes
from app.modules.fees.models import FeePayment
from app.modules.settings.models import CoachingSetting
from app.modules.students.models import ApprovalStatus, Student
from app.modules.students.services import validate_class_name
from app.modules.users.models import User
from app.modules.whatsapp.models import WhatsAppLog, WhatsAppTemplate
from app.modules.whatsapp.provider import (
    ClickToChatWhatsAppProvider,
    MetaCloudWhatsAppProvider,
)
from app.modules.whatsapp.schemas import (
    WhatsAppBulkSendRequest,
    WhatsAppBulkSendResponse,
    WhatsAppDispatchItemOut,
    WhatsAppGenerateLinkRequest,
    WhatsAppGeneratedLinkOut,
    WhatsAppLogOut,
    WhatsAppStatusOut,
    WhatsAppTemplateOut,
    WhatsAppTemplateUpdateRequest,
)

wa_link_provider = ClickToChatWhatsAppProvider()
meta_provider = MetaCloudWhatsAppProvider()


class _SafeFormatDict(dict):
    def __missing__(self, key: str) -> str:
        return "{" + key + "}"


def _normalize_wa_phone(raw_phone: str) -> str:
    digits = re.sub(r"\D", "", raw_phone or "")
    if len(digits) == 10:
        return f"{settings.WHATSAPP_DEFAULT_COUNTRY_CODE}{digits}"
    return digits


def _serialize_template(t: WhatsAppTemplate) -> WhatsAppTemplateOut:
    return WhatsAppTemplateOut(
        id=t.id,
        key=t.key,
        title=t.title,
        category=t.category,
        body=t.body,
        meta_template_name=t.meta_template_name,
        is_active=t.is_active,
        updated_at=t.updated_at,
    )


def _serialize_log(row: WhatsAppLog) -> WhatsAppLogOut:
    return WhatsAppLogOut(
        id=row.id,
        student_id=row.student_id,
        student_name=row.student_name,
        class_name=row.class_name,
        recipient_phone=row.recipient_phone,
        template_key=row.template_key,
        message_body=row.message_body,
        channel=row.channel,
        meta_message_id=row.meta_message_id,
        status=row.status,
        error_message=row.error_message,
        created_at=row.created_at,
    )


def get_whatsapp_status() -> WhatsAppStatusOut:
    configured = meta_provider.is_configured()
    return WhatsAppStatusOut(
        cloud_api_configured=configured,
        mode="cloud_api" if configured else "wa_link_fallback",
        api_version=settings.WHATSAPP_API_VERSION,
        phone_number_id_masked=meta_provider.masked_phone_id(),
    )


def list_templates(db: Session) -> list[WhatsAppTemplateOut]:
    rows = db.query(WhatsAppTemplate).order_by(WhatsAppTemplate.id.asc()).all()
    return [_serialize_template(row) for row in rows]


def update_template(
    db: Session,
    key: str,
    payload: WhatsAppTemplateUpdateRequest,
) -> WhatsAppTemplateOut:
    template = db.query(WhatsAppTemplate).filter(WhatsAppTemplate.key == key).first()
    if not template:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"WhatsApp template '{key}' not found.",
        )

    if payload.title is not None:
        template.title = payload.title.strip()
    template.body = payload.body.strip()
    if payload.meta_template_name is not None:
        template.meta_template_name = payload.meta_template_name.strip() or None
    if payload.is_active is not None:
        template.is_active = payload.is_active

    db.add(template)
    db.commit()
    db.refresh(template)
    return _serialize_template(template)


def render_message_for_student(
    db: Session,
    *,
    student: Student,
    template_body: str,
    coaching_name: str,
    payment: FeePayment | None = None,
    custom_note: str | None = None,
    extra_variables: dict[str, str] | None = None,
) -> str:
    total_fees = float(student.fee_plan.total_fees) if student.fee_plan else 0.0
    total_paid_all = float(sum((p.amount_paid for p in student.payments), Decimal("0.00")))
    pending = max(total_fees - total_paid_all, 0.0) if student.fee_plan else 0.0

    receipt_no = ""
    paid_this_time = total_paid_all
    if payment is not None:
        receipt_no = payment.receipt_number
        paid_this_time = float(payment.amount_paid)
    elif student.payments:
        receipt_no = student.payments[0].receipt_number

    variables = _SafeFormatDict(
        student_name=student.student_name,
        parent_name=student.parent_name,
        registration_no=student.registration_no,
        **{"class": student.class_name},
        total_fees=f"{total_fees:,.0f}",
        paid_amount=f"{paid_this_time:,.0f}",
        total_paid=f"{total_paid_all:,.0f}",
        pending_amount=f"{pending:,.0f}",
        receipt_no=receipt_no or "N/A",
        coaching_name=coaching_name,
        custom_note=(custom_note or "").strip() or "Please contact the coaching office for details.",
        marks="N/A",
        total_marks="N/A",
        rank="N/A",
        subject="",
        test_title="",
        note_title="",
    )
    if extra_variables:
        variables.update(extra_variables)

    return template_body.format_map(variables)


def _resolve_template_and_coaching(
    db: Session,
    template_key: str,
    override_body: str | None,
) -> tuple[str, str | None, str]:
    tpl = db.query(WhatsAppTemplate).filter(WhatsAppTemplate.key == template_key).first()
    if override_body and override_body.strip():
        body = override_body.strip()
        meta_name = tpl.meta_template_name if tpl else None
    else:
        if not tpl:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"WhatsApp template '{template_key}' not found.",
            )
        body = tpl.body
        meta_name = tpl.meta_template_name

    coaching = db.query(CoachingSetting).first()
    coaching_name = coaching.coaching_name if coaching else settings.APP_NAME
    return body, meta_name, coaching_name


def generate_student_whatsapp_link(
    db: Session,
    current_user: User,
    payload: WhatsAppGenerateLinkRequest,
) -> WhatsAppGeneratedLinkOut:
    student = (
        db.query(Student)
        .options(joinedload(Student.fee_plan), joinedload(Student.payments))
        .filter(Student.id == payload.student_id)
        .first()
    )
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    ensure_class_access(db, current_user, student.class_name)

    template_body, _meta_name, coaching_name = _resolve_template_and_coaching(
        db,
        payload.template_key,
        payload.override_body,
    )

    payment = None
    if payload.payment_id is not None:
        payment = (
            db.query(FeePayment)
            .filter(FeePayment.id == payload.payment_id, FeePayment.student_id == student.id)
            .first()
        )
        if not payment:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment not found for student.")

    rendered_message = render_message_for_student(
        db,
        student=student,
        template_body=template_body,
        coaching_name=coaching_name,
        payment=payment,
        custom_note=payload.custom_note,
        extra_variables=payload.extra_variables,
    )
    phone_digits = _normalize_wa_phone(student.parent_whatsapp)
    wa_url = wa_link_provider.build_click_to_chat_url(phone_digits, rendered_message)

    return WhatsAppGeneratedLinkOut(
        student_id=student.id,
        student_name=student.student_name,
        parent_name=student.parent_name,
        phone=phone_digits,
        template_key=payload.template_key,
        message=rendered_message,
        wa_url=wa_url,
    )


def dispatch_to_students(
    db: Session,
    current_user: User,
    *,
    students: list[Student],
    template_key: str,
    template_body: str,
    meta_template_name: str | None,
    coaching_name: str,
    custom_note: str | None = None,
    use_meta_template: bool = False,
    per_student_vars: dict[int, dict[str, str]] | None = None,
    shared_vars: dict[str, str] | None = None,
) -> WhatsAppBulkSendResponse:
    cloud_configured = meta_provider.is_configured()
    items: list[WhatsAppDispatchItemOut] = []
    sent_count = 0
    failed_count = 0
    fallback_count = 0

    for student in students:
        merged_vars: dict[str, str] = {}
        if shared_vars:
            merged_vars.update(shared_vars)
        if per_student_vars and student.id in per_student_vars:
            merged_vars.update(per_student_vars[student.id])

        message = render_message_for_student(
            db,
            student=student,
            template_body=template_body,
            coaching_name=coaching_name,
            custom_note=custom_note,
            extra_variables=merged_vars or None,
        )
        phone_digits = _normalize_wa_phone(student.parent_whatsapp)
        wa_url = wa_link_provider.build_click_to_chat_url(phone_digits, message)

        if cloud_configured:
            ok, meta_id, err_msg = meta_provider.send_message(
                phone_digits=phone_digits,
                message_body=message,
                meta_template_name=meta_template_name,
                use_meta_template=use_meta_template,
                template_params=[student.parent_name, student.student_name, student.class_name],
            )
            channel = "cloud_api"
            msg_status = "sent" if ok else "failed"
            if ok:
                sent_count += 1
            else:
                failed_count += 1
        else:
            ok, meta_id, err_msg = False, None, None
            channel = "wa_link"
            msg_status = "fallback_wa_link"
            fallback_count += 1

        db.add(
            WhatsAppLog(
                student_id=student.id,
                student_name=student.student_name,
                class_name=student.class_name,
                recipient_phone=phone_digits,
                template_key=template_key,
                message_body=message,
                channel=channel,
                meta_message_id=meta_id,
                status=msg_status,
                error_message=err_msg,
                sent_by=current_user.id,
            )
        )

        items.append(
            WhatsAppDispatchItemOut(
                student_id=student.id,
                student_name=student.student_name,
                class_name=student.class_name,
                parent_name=student.parent_name,
                phone=phone_digits,
                message=message,
                wa_url=wa_url,
                channel=channel,
                status=msg_status,
                meta_message_id=meta_id,
                error_message=err_msg,
            )
        )

    db.commit()
    return WhatsAppBulkSendResponse(
        mode_used="cloud_api" if cloud_configured else "wa_link_fallback",
        cloud_api_configured=cloud_configured,
        total_recipients=len(items),
        sent_count=sent_count,
        failed_count=failed_count,
        fallback_count=fallback_count,
        items=items,
    )


def dispatch_bulk_whatsapp(
    db: Session,
    current_user: User,
    payload: WhatsAppBulkSendRequest,
) -> WhatsAppBulkSendResponse:
    scoped_classes = get_scoped_classes(db, current_user)
    query = (
        db.query(Student)
        .options(joinedload(Student.fee_plan), joinedload(Student.payments))
        .filter(
            Student.approval_status == ApprovalStatus.APPROVED.value,
            Student.is_active.is_(True),
        )
    )

    if scoped_classes is not None:
        if not scoped_classes:
            students: list[Student] = []
        else:
            query = query.filter(Student.class_name.in_(scoped_classes))
            students = []
    else:
        students = []

    if scoped_classes is None or scoped_classes:
        if payload.audience == "class":
            if not payload.target_class:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="target_class is required when audience is 'class'.",
                )
            validate_class_name(payload.target_class)
            ensure_class_access(db, current_user, payload.target_class)
            query = query.filter(Student.class_name == payload.target_class)
        elif payload.audience == "pending_fees":
            if payload.target_class:
                validate_class_name(payload.target_class)
                ensure_class_access(db, current_user, payload.target_class)
                query = query.filter(Student.class_name == payload.target_class)
        elif payload.audience == "student_ids":
            if not payload.student_ids:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="student_ids is required when audience is 'student_ids'.",
                )
            query = query.filter(Student.id.in_(payload.student_ids))

        candidates = query.order_by(Student.class_name.asc(), Student.student_name.asc()).all()
        if payload.audience == "student_ids":
            for s in candidates:
                ensure_class_access(db, current_user, s.class_name)

        if payload.audience == "pending_fees":
            students = []
            for s in candidates:
                if not s.fee_plan:
                    continue
                paid = sum((p.amount_paid for p in s.payments), Decimal("0.00"))
                if s.fee_plan.total_fees > paid:
                    students.append(s)
        else:
            students = candidates

    template_body, meta_name, coaching_name = _resolve_template_and_coaching(
        db,
        payload.template_key,
        payload.override_body,
    )

    return dispatch_to_students(
        db,
        current_user,
        students=students,
        template_key=payload.template_key,
        template_body=template_body,
        meta_template_name=meta_name,
        coaching_name=coaching_name,
        custom_note=payload.custom_note,
        use_meta_template=payload.use_meta_template,
        shared_vars=payload.extra_variables,
    )


def list_whatsapp_logs(
    db: Session,
    current_user: User,
    *,
    class_name: str | None = None,
    status_filter: str | None = None,
    limit: int = 100,
) -> list[WhatsAppLogOut]:
    scoped_classes = get_scoped_classes(db, current_user)
    if class_name:
        validate_class_name(class_name)
        ensure_class_access(db, current_user, class_name)

    query = db.query(WhatsAppLog)
    if scoped_classes is not None:
        if not scoped_classes:
            return []
        query = query.filter(WhatsAppLog.class_name.in_(scoped_classes))

    if class_name:
        query = query.filter(WhatsAppLog.class_name == class_name)
    if status_filter:
        query = query.filter(WhatsAppLog.status == status_filter)

    rows = (
        query.order_by(WhatsAppLog.created_at.desc(), WhatsAppLog.id.desc())
        .limit(min(max(limit, 1), 300))
        .all()
    )
    return [_serialize_log(r) for r in rows]


def process_meta_webhook_statuses(db: Session, payload: dict) -> int:
    updated = 0
    for entry in payload.get("entry", []):
        for change in entry.get("changes", []):
            value = change.get("value", {})
            for st in value.get("statuses", []):
                msg_id = st.get("id")
                new_status = st.get("status")
                if not msg_id or not new_status:
                    continue
                row = (
                    db.query(WhatsAppLog)
                    .filter(WhatsAppLog.meta_message_id == msg_id)
                    .first()
                )
                if row:
                    row.status = new_status
                    errors = st.get("errors")
                    if errors and isinstance(errors, list):
                        row.error_message = errors[0].get("message") or str(errors[0])
                    db.add(row)
                    updated += 1
    if updated:
        db.commit()
    return updated
