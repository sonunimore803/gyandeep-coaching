from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_roles
from app.modules.students.schemas import (
    PublicRegistrationResponse,
    StudentApprovalRequest,
    StudentListResponse,
    StudentOut,
    StudentStatusRequest,
    StudentUpdate,
)
from app.modules.students.services import (
    _class_teacher_lookup,
    create_student_by_admin,
    get_student_for_user,
    list_students,
    register_student_public,
    serialize_student,
    set_student_active_status,
    set_student_approval,
    update_student,
    update_student_photo,
)
from app.modules.users.models import User, UserRole

router = APIRouter(prefix="/students", tags=["Students"])


@router.post("/register", response_model=PublicRegistrationResponse, status_code=status.HTTP_201_CREATED)
async def public_register_student(
    student_name: str = Form(...),
    class_name: str = Form(...),
    school_name: str = Form(...),
    parent_name: str = Form(...),
    parent_whatsapp: str = Form(...),
    address: str = Form(...),
    password: str | None = Form(None),
    photo: UploadFile | None = File(None),
    db: Session = Depends(get_db),
):
    return await register_student_public(
        db,
        student_name=student_name,
        class_name=class_name,
        school_name=school_name,
        parent_name=parent_name,
        parent_whatsapp=parent_whatsapp,
        address=address,
        password=password,
        photo=photo,
    )



@router.post("/me/photo", response_model=StudentOut)
async def upload_my_student_photo(
    photo: UploadFile = File(...),
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    if not current_user.student_profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student profile not found.")
    return await update_student_photo(db, current_user, current_user.student_profile.id, photo)

@router.get("/me", response_model=StudentOut)
def get_my_student_profile(
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    if not current_user.student_profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student profile not found.")
    student = get_student_for_user(db, current_user, current_user.student_profile.id)
    return serialize_student(student, _class_teacher_lookup(db))


@router.get("", response_model=StudentListResponse)
def read_students(
    class_name: str | None = Query(None),
    approval_status: str | None = Query(None),
    is_active: bool | None = Query(None),
    search: str | None = Query(None),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return list_students(
        db,
        current_user,
        class_name=class_name,
        approval_status=approval_status,
        is_active=is_active,
        search=search,
    )


@router.post("", response_model=StudentOut, status_code=status.HTTP_201_CREATED)
async def admin_create_student(
    student_name: str = Form(...),
    class_name: str = Form(...),
    school_name: str = Form(...),
    parent_name: str = Form(...),
    parent_whatsapp: str = Form(...),
    address: str = Form(...),
    password: str | None = Form(None),
    photo: UploadFile | None = File(None),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return await create_student_by_admin(
        db,
        current_user,
        student_name=student_name,
        class_name=class_name,
        school_name=school_name,
        parent_name=parent_name,
        parent_whatsapp=parent_whatsapp,
        address=address,
        password=password,
        photo=photo,
    )


@router.get("/{student_id}", response_model=StudentOut)
def read_student_detail(
    student_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    student = get_student_for_user(db, current_user, student_id)
    return serialize_student(student, _class_teacher_lookup(db))


@router.patch("/{student_id}", response_model=StudentOut)
def edit_student(
    student_id: int,
    payload: StudentUpdate,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return update_student(db, current_user, student_id, payload)


@router.post("/{student_id}/photo", response_model=StudentOut)
async def upload_student_photo(
    student_id: int,
    photo: UploadFile = File(...),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return await update_student_photo(db, current_user, student_id, photo)


@router.patch("/{student_id}/approval", response_model=StudentOut)
def approve_or_reject_student(
    student_id: int,
    payload: StudentApprovalRequest,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return set_student_approval(
        db,
        current_user,
        student_id,
        payload.approval_status,
        payload.rejection_reason,
    )


@router.patch("/{student_id}/status", response_model=StudentOut)
def toggle_student_status(
    student_id: int,
    payload: StudentStatusRequest,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return set_student_active_status(db, current_user, student_id, payload.is_active)
