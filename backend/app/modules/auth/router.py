from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.modules.auth.schemas import (
    ChangePasswordRequest,
    LoginRequest,
    LogoutRequest,
    ProfileUpdateRequest,
    RefreshRequest,
    TokenResponse,
    UserSummary,
)
from app.modules.auth.services import (
    authenticate_user,
    build_user_summary,
    change_user_password,
    revoke_refresh_token,
    rotate_refresh_token,
    update_user_profile,
)
from app.modules.users.models import User

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    return authenticate_user(
        db=db,
        identifier=payload.identifier,
        password=payload.password,
        portal_type=payload.portal_type,
    )


@router.post("/refresh", response_model=TokenResponse)
def refresh_tokens(payload: RefreshRequest, db: Session = Depends(get_db)):
    return rotate_refresh_token(db, payload.refresh_token)


@router.post("/logout", status_code=status.HTTP_200_OK)
def logout(
    payload: LogoutRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    revoke_refresh_token(db, current_user, payload.refresh_token)
    return {"message": "Logged out successfully."}


@router.get("/me", response_model=UserSummary)
def get_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return build_user_summary(db, current_user)


@router.patch("/profile", response_model=UserSummary)
@router.put("/profile", response_model=UserSummary)
def edit_my_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return update_user_profile(
        db,
        current_user,
        full_name=payload.full_name,
        email=str(payload.email) if payload.email is not None else None,
        phone=payload.phone,
    )


@router.post("/change-password", status_code=status.HTTP_200_OK)
@router.put("/change-password", status_code=status.HTTP_200_OK)
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    change_user_password(db, current_user, payload.current_password, payload.new_password)
    return {"message": "Password updated successfully."}
