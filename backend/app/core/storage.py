import base64
from io import BytesIO
from pathlib import Path
import uuid

from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import settings

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_NOTE_EXTENSIONS = {
    ".pdf",
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".doc",
    ".docx",
    ".ppt",
    ".pptx",
    ".txt",
}


async def save_student_photo(file: UploadFile) -> str:
    """Validate, sanitize via Pillow, resize, and save an optional student photo."""
    if not file or not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Empty photo file provided.",
        )

    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only JPG, JPEG, PNG, or WEBP images are allowed for student photo.",
        )

    content = await file.read()
    max_bytes = settings.MAX_PHOTO_SIZE_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Photo size must not exceed {settings.MAX_PHOTO_SIZE_MB} MB.",
        )

    try:
        image = Image.open(BytesIO(content))
        image = ImageOps.exif_transpose(image)
        if image.mode in ("RGBA", "LA", "P"):
            background = Image.new("RGB", image.size, (15, 15, 20))
            if image.mode == "P":
                image = image.convert("RGBA")
            background.paste(image, mask=image.split()[-1] if image.mode == "RGBA" else None)
            image = background
        elif image.mode != "RGB":
            image = image.convert("RGB")

        image.thumbnail((600, 600), Image.Resampling.LANCZOS)
    except UnidentifiedImageError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is not a valid image.",
        )

    buf = BytesIO()
    image.save(buf, format="JPEG", quality=85, optimize=True)
    b64 = base64.b64encode(buf.getvalue()).decode("utf-8")
    return f"data:image/jpeg;base64,{b64}"


def _classify_note_type(ext: str) -> str:
    if ext == ".pdf":
        return "pdf"
    if ext in ALLOWED_IMAGE_EXTENSIONS:
        return "image"
    return "document"


async def save_note_file(file: UploadFile) -> tuple[str, str, str, int]:
    """Validate and store class study notes (PDF, image, or document)."""
    if not file or not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Note file is required.",
        )

    original_name = Path(file.filename).name
    ext = Path(original_name).suffix.lower()
    if ext not in ALLOWED_NOTE_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Supported note formats: PDF, JPG, PNG, WEBP, DOC, DOCX, PPT, PPTX, TXT.",
        )

    content = await file.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded note file is empty.",
        )

    max_bytes = settings.MAX_NOTE_SIZE_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Note file size must not exceed {settings.MAX_NOTE_SIZE_MB} MB.",
        )

    mime_map = {
        ".pdf": "application/pdf",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
        ".txt": "text/plain",
    }
    mime = mime_map.get(ext, "application/octet-stream")
    b64 = base64.b64encode(content).decode("utf-8")
    return f"data:{mime};base64,{b64}", _classify_note_type(ext), original_name, len(content)


def resolve_upload_file(file_url: str | None) -> Path | None:
    if not file_url or not file_url.startswith("/uploads/"):
        return None
    rel = file_url.removeprefix("/uploads/").lstrip("/\\")
    target = (settings.upload_path / rel).resolve()
    upload_root = settings.upload_path.resolve()
    if upload_root in target.parents and target.is_file():
        return target
    return None


def delete_uploaded_file(file_url: str | None) -> None:
    if not file_url or file_url.startswith("data:"):
        return
    target = resolve_upload_file(file_url)
    if target:
        target.unlink(missing_ok=True)
