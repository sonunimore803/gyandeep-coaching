from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_roles
from app.modules.users.models import User, UserRole
from app.modules.users.schemas import (
    ClassAssignmentEntry,
    ClassMapUpdateRequest,
    TeacherCreate,
    TeacherOut,
    TeacherUpdate,
)
from app.modules.users.services import (
    create_teacher,
    delete_teacher,
    get_class_map,
    list_teachers,
    update_class_map,
    update_teacher,
)

router = APIRouter(prefix="/teachers", tags=["Teachers & Class Allocation"])


@router.get("/class-map", response_model=list[ClassAssignmentEntry])
def read_class_map(
    _current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return get_class_map(db)


@router.put("/class-map", response_model=list[ClassAssignmentEntry])
def save_class_map(
    payload: ClassMapUpdateRequest,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db),
):
    return update_class_map(db, payload.assignments, current_user.id)


@router.get("", response_model=list[TeacherOut])
def read_teachers(
    _current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db),
):
    return list_teachers(db)


@router.post("", response_model=TeacherOut, status_code=status.HTTP_201_CREATED)
def add_teacher(
    payload: TeacherCreate,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db),
):
    return create_teacher(db, payload, current_user.id)


@router.patch("/{teacher_id}", response_model=TeacherOut)
def edit_teacher(
    teacher_id: int,
    payload: TeacherUpdate,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db),
):
    return update_teacher(db, teacher_id, payload, current_user.id)


@router.delete("/{teacher_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_teacher(
    teacher_id: int,
    _current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db),
):
    delete_teacher(db, teacher_id)
