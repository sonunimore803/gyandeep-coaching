from datetime import datetime
from pydantic import BaseModel

from app.modules.whatsapp.schemas import WhatsAppBulkSendResponse


class NoteOut(BaseModel):
    id: int
    title: str
    description: str | None
    class_name: str
    subject: str
    file_url: str
    file_name: str
    file_type: str
    file_size: int
    uploaded_by_name: str
    created_at: datetime


class NoteUploadResponse(BaseModel):
    note: NoteOut
    whatsapp_dispatch: WhatsAppBulkSendResponse | None = None
