import mimetypes
from pathlib import Path

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.orm import Session, joinedload

from app.core.dependencies import ensure_class_access, get_scoped_classes
from app.core.storage import delete_uploaded_file, resolve_upload_file, save_note_file
from app.modules.notes.models import Note
from app.modules.notes.schemas import NoteOut, NoteUploadResponse
from app.modules.students.services import validate_class_name
from app.modules.users.models import User, UserRole
from app.modules.whatsapp.schemas import WhatsAppBulkSendRequest
from app.modules.whatsapp.services import dispatch_bulk_whatsapp


def _serialize_note(note: Note) -> NoteOut:
    uploader_name = "Gyandeep Faculty"
    if note.uploader:
        suffix = f" ({note.uploader.title_prefix})" if note.uploader.title_prefix else ""
        uploader_name = f"{note.uploader.full_name}{suffix}"
    return NoteOut(
        id=note.id,
        title=note.title,
        description=note.description,
        class_name=note.class_name,
        subject=note.subject,
        file_url="" if (note.file_url and note.file_url.startswith("data:")) else note.file_url,
        file_name=note.file_name,
        file_type=note.file_type,
        file_size=note.file_size,
        uploaded_by_name=uploader_name,
        created_at=note.created_at,
    )


async def upload_note(
    db: Session,
    current_user: User,
    *,
    title: str,
    description: str | None,
    class_name: str,
    subject: str,
    notify_parents: bool,
    file: UploadFile,
) -> NoteUploadResponse:
    validate_class_name(class_name)
    ensure_class_access(db, current_user, class_name)

    if len(title.strip()) < 2:
        raise HTTPException(status_code=400, detail="Note title must be at least 2 characters.")
    if len(subject.strip()) < 2:
        raise HTTPException(status_code=400, detail="Subject must be at least 2 characters.")

    file_url, file_type, original_name, file_size = await save_note_file(file)

    note = Note(
        title=title.strip(),
        description=description.strip() if description and description.strip() else None,
        class_name=class_name,
        subject=subject.strip(),
        file_url=file_url,
        file_name=original_name,
        file_type=file_type,
        file_size=file_size,
        uploaded_by=current_user.id,
    )
    db.add(note)
    db.commit()
    db.refresh(note)

    note = db.query(Note).options(joinedload(Note.uploader)).filter(Note.id == note.id).first()

    dispatch = None
    if notify_parents:
        dispatch = dispatch_bulk_whatsapp(
            db,
            current_user,
            WhatsAppBulkSendRequest(
                audience="class",
                target_class=class_name,  # type: ignore[arg-type]
                template_key="notes_uploaded",
                extra_variables={
                    "subject": note.subject,
                    "note_title": note.title,
                },
            ),
        )

    return NoteUploadResponse(note=_serialize_note(note), whatsapp_dispatch=dispatch)


def list_notes(
    db: Session,
    current_user: User,
    *,
    class_name: str | None = None,
    subject: str | None = None,
    search: str | None = None,
) -> list[NoteOut]:
    query = db.query(Note).options(joinedload(Note.uploader))

    if current_user.role == UserRole.STUDENT.value:
        if not current_user.student_profile:
            return []
        student_cls = current_user.student_profile.class_name
        if class_name and class_name != student_cls:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Students can view notes only for their own class.",
            )
        query = query.filter(Note.class_name == student_cls)
    else:
        scoped = get_scoped_classes(db, current_user)
        if class_name:
            validate_class_name(class_name)
            ensure_class_access(db, current_user, class_name)
            query = query.filter(Note.class_name == class_name)
        elif scoped is not None:
            if not scoped:
                return []
            query = query.filter(Note.class_name.in_(scoped))

    notes = query.order_by(Note.created_at.desc(), Note.id.desc()).all()

    if subject and subject.strip():
        subj_q = subject.strip().lower()
        notes = [n for n in notes if n.subject.lower() == subj_q]

    if search and search.strip():
        q = search.strip().lower()
        notes = [
            n
            for n in notes
            if q in n.title.lower()
            or q in (n.description or "").lower()
            or q in n.subject.lower()
        ]

    return [_serialize_note(n) for n in notes]


def get_note_file_for_download(
    db: Session,
    current_user: User,
    note_id: int,
) -> tuple[Path, str, str]:
    note = db.get(Note, note_id)
    if not note:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found.")

    if current_user.role == UserRole.STUDENT.value:
        if not current_user.student_profile or current_user.student_profile.class_name != note.class_name:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Access denied: this note belongs to another class.",
            )
    else:
        ensure_class_access(db, current_user, note.class_name)

    path = resolve_upload_file(note.file_url)
    if not path:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Note file is missing on server storage.",
        )

    mime_type, _ = mimetypes.guess_type(note.file_name)
    return path, note.file_name, mime_type or "application/octet-stream"


def delete_note(db: Session, current_user: User, note_id: int) -> None:
    note = db.get(Note, note_id)
    if not note:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found.")

    ensure_class_access(db, current_user, note.class_name)
    file_url = note.file_url
    db.delete(note)
    db.commit()
    delete_uploaded_file(file_url)
