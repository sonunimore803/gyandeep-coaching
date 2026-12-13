from app.modules.notes.models import Note
import base64
from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_roles
from app.modules.notes.schemas import NoteOut, NoteUploadResponse
from app.modules.notes.services import (
    delete_note,
    get_note_file_for_download,
    list_notes,
    upload_note,
)
from app.modules.users.models import User, UserRole

router = APIRouter(prefix="/notes", tags=["Study Notes"])


@router.get("", response_model=list[NoteOut])
def read_notes(
    class_name: str | None = Query(None),
    subject: str | None = Query(None),
    search: str | None = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list_notes(
        db,
        current_user,
        class_name=class_name,
        subject=subject,
        search=search,
    )


@router.post("", response_model=NoteUploadResponse, status_code=status.HTTP_201_CREATED)
async def create_note(
    title: str = Form(...),
    class_name: str = Form(...),
    subject: str = Form(...),
    description: str | None = Form(None),
    notify_parents: bool = Form(False),
    file: UploadFile = File(...),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return await upload_note(
        db,
        current_user,
        title=title,
        description=description,
        class_name=class_name,
        subject=subject,
        notify_parents=notify_parents,
        file=file,
    )


@router.get("/{note_id}/download")
def download_note_file(
    note_id: int,
    download: bool = Query(False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    note_obj = db.query(Note).filter(Note.id == note_id).first()
    if note_obj and getattr(note_obj, "file_url", "").startswith("data:"):
        header, b64data = note_obj.file_url.split(",", 1)
        media_type = header.split(";")[0].replace("data:", "") or "application/pdf"
        raw_bytes = base64.b64decode(b64data)
        ext = "pdf" if "pdf" in media_type else "png" if "png" in media_type else "jpg"
        filename = f"{note_obj.title.replace(' ', '_')}.{ext}"
        disposition = "attachment" if download else "inline"
        return Response(
            content=raw_bytes,
            media_type=media_type,
            headers={"Content-Disposition": f'{disposition}; filename="{filename}"'},
        )
    note_obj = db.get(Note, note_id)
    if note_obj and note_obj.file_url and note_obj.file_url.startswith("data:"):
        header, b64data = note_obj.file_url.split(",", 1)
        media_type = header.split(";")[0].replace("data:", "") or "application/pdf"
        raw_bytes = base64.b64decode(b64data)
        disposition = "attachment" if download else "inline"
        return Response(
            content=raw_bytes,
            media_type=media_type,
            headers={"Content-Disposition": f'{disposition}; filename="{note_obj.file_name}"'},
        )
    path, filename, media_type = get_note_file_for_download(db, current_user, note_id)
    disposition = "attachment" if download else "inline"
    return Response(
        content=path.read_bytes(),
        media_type=media_type,
        headers={"Content-Disposition": f'{disposition}; filename="{filename}"'},
    )


@router.delete("/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_note(
    note_id: int,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    delete_note(db, current_user, note_id)
