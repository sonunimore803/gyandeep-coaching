from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field

ClassNameLiteral = Literal["5th", "6th", "7th", "8th", "9th", "10th"]


class WhatsAppTemplateOut(BaseModel):
    id: int
    key: str
    title: str
    category: str
    body: str
    meta_template_name: str | None
    is_active: bool
    updated_at: datetime


class WhatsAppTemplateUpdateRequest(BaseModel):
    title: str | None = Field(None, min_length=2, max_length=120)
    body: str = Field(..., min_length=5, max_length=2000)
    meta_template_name: str | None = Field(None, max_length=100)
    is_active: bool | None = None


class WhatsAppGenerateLinkRequest(BaseModel):
    student_id: int
    template_key: str = Field(..., min_length=2, max_length=50)
    payment_id: int | None = None
    custom_note: str | None = Field(None, max_length=1000)
    override_body: str | None = Field(None, max_length=2000)
    extra_variables: dict[str, str] | None = None


class WhatsAppGeneratedLinkOut(BaseModel):
    student_id: int
    student_name: str
    parent_name: str
    phone: str
    template_key: str
    message: str
    wa_url: str


class WhatsAppStatusOut(BaseModel):
    cloud_api_configured: bool
    mode: Literal["cloud_api", "wa_link_fallback"]
    api_version: str
    phone_number_id_masked: str | None = None


class WhatsAppBulkSendRequest(BaseModel):
    audience: Literal["all", "class", "pending_fees", "student_ids"]
    target_class: ClassNameLiteral | None = None
    student_ids: list[int] | None = None
    template_key: str = Field(..., min_length=2, max_length=50)
    custom_note: str | None = Field(None, max_length=1000)
    override_body: str | None = Field(None, max_length=2000)
    use_meta_template: bool = False
    extra_variables: dict[str, str] | None = None


class WhatsAppDispatchItemOut(BaseModel):
    student_id: int
    student_name: str
    class_name: str
    parent_name: str
    phone: str
    message: str
    wa_url: str
    channel: str
    status: str
    meta_message_id: str | None = None
    error_message: str | None = None


class WhatsAppBulkSendResponse(BaseModel):
    mode_used: Literal["cloud_api", "wa_link_fallback"]
    cloud_api_configured: bool
    total_recipients: int
    sent_count: int
    failed_count: int
    fallback_count: int
    items: list[WhatsAppDispatchItemOut]


class WhatsAppLogOut(BaseModel):
    id: int
    student_id: int | None
    student_name: str | None
    class_name: str | None
    recipient_phone: str
    template_key: str | None
    message_body: str
    channel: str
    meta_message_id: str | None
    status: str
    error_message: str | None
    created_at: datetime
