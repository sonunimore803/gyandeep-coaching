from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_roles
from app.modules.fees.schemas import (
    FeeLedgerListResponse,
    FeePaymentCreateRequest,
    FeePaymentOut,
    FeePlanUpsertRequest,
    StudentFeeLedgerOut,
)
from app.modules.fees.services import (
    build_payment_receipt_pdf,
    get_student_fee_ledger,
    list_fee_summaries,
    record_fee_payment,
    upsert_fee_plan,
)
from app.modules.users.models import User, UserRole

router = APIRouter(prefix="/fees", tags=["Fees Management"])


@router.get("/students", response_model=FeeLedgerListResponse)
def read_fee_summaries(
    class_name: str | None = Query(None),
    status_filter: str | None = Query(None, pattern="^(all|pending|paid|no_plan)$"),
    search: str | None = Query(None),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return list_fee_summaries(
        db,
        current_user,
        class_name=class_name,
        status_filter=None if status_filter == "all" else status_filter,
        search=search,
        defaulters_only=False,
    )


@router.get("/defaulters", response_model=FeeLedgerListResponse)
def read_fee_defaulters(
    class_name: str | None = Query(None),
    search: str | None = Query(None),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return list_fee_summaries(
        db,
        current_user,
        class_name=class_name,
        search=search,
        defaulters_only=True,
    )


@router.get("/me", response_model=StudentFeeLedgerOut)
def read_my_fees(
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    if not current_user.student_profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student profile not found.")
    return get_student_fee_ledger(db, current_user, current_user.student_profile.id)


@router.get("/student/{student_id}", response_model=StudentFeeLedgerOut)
def read_student_fees(
    student_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_student_fee_ledger(db, current_user, student_id)


@router.put("/student/{student_id}/plan", response_model=StudentFeeLedgerOut)
def set_student_fee_plan(
    student_id: int,
    payload: FeePlanUpsertRequest,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return upsert_fee_plan(db, current_user, student_id, payload)


@router.post("/student/{student_id}/payments", response_model=FeePaymentOut, status_code=status.HTTP_201_CREATED)
def add_fee_payment(
    student_id: int,
    payload: FeePaymentCreateRequest,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return record_fee_payment(db, current_user, student_id, payload)


@router.get("/payments/{payment_id}/receipt")
def download_payment_receipt(
    payment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pdf_bytes, filename = build_payment_receipt_pdf(db, current_user, payment_id)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{filename}"'},
    )
