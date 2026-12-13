from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_roles
from app.modules.tests.schemas import (
    OfflineMarksBatchRequest,
    SendTestMarksWhatsAppRequest,
    SendTestMarksWhatsAppResponse,
    StartTestResponse,
    StudentReportCardOut,
    StudentTestItemOut,
    SubmitTestRequest,
    SubmitTestResponse,
    TestCreateRequest,
    TestResultsPageOut,
    TestSummaryOut,
    TestUpdateRequest,
)
from app.modules.tests.services import (
    _get_approved_student,
    create_test,
    delete_test,
    get_student_report_card,
    get_test_results_page,
    list_student_results,
    list_student_tests,
    list_tests_for_staff,
    save_offline_marks,
    send_test_marks_on_whatsapp,
    start_online_test_attempt,
    submit_online_test_attempt,
    update_test,
)
from app.modules.users.models import User, UserRole

router = APIRouter(prefix="/tests", tags=["Tests & Marks"])


@router.get("/my", response_model=list[StudentTestItemOut])
def read_my_tests(
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    return list_student_tests(db, current_user)


@router.get("/my-results", response_model=list[StudentTestItemOut])
def read_my_results(
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    return list_student_results(db, current_user)


@router.get("/my-report-card", response_model=StudentReportCardOut)
def read_my_report_card(
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    student = _get_approved_student(current_user)
    return get_student_report_card(db, current_user, student.id)


@router.get("/student/{student_id}/report-card", response_model=StudentReportCardOut)
def read_student_report_card(
    student_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_student_report_card(db, current_user, student_id)


@router.post("/{test_id}/start", response_model=StartTestResponse)
def start_test(
    test_id: int,
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    return start_online_test_attempt(db, current_user, test_id)


@router.post("/{test_id}/submit", response_model=SubmitTestResponse)
def submit_test(
    test_id: int,
    payload: SubmitTestRequest,
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    return submit_online_test_attempt(db, current_user, test_id, payload)


@router.get("", response_model=list[TestSummaryOut])
def read_tests(
    class_name: str | None = Query(None),
    test_type: str | None = Query(None),
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return list_tests_for_staff(db, current_user, class_name=class_name, test_type=test_type)


@router.post("", response_model=TestSummaryOut, status_code=status.HTTP_201_CREATED)
def add_test(
    payload: TestCreateRequest,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return create_test(db, current_user, payload)


@router.patch("/{test_id}", response_model=TestSummaryOut)
def edit_test(
    test_id: int,
    payload: TestUpdateRequest,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return update_test(db, current_user, test_id, payload)


@router.delete("/{test_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_test(
    test_id: int,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    delete_test(db, current_user, test_id)


@router.get("/{test_id}/results", response_model=TestResultsPageOut)
def read_test_results(
    test_id: int,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return get_test_results_page(db, current_user, test_id)


@router.post("/{test_id}/offline-marks", response_model=TestResultsPageOut)
def record_offline_marks(
    test_id: int,
    payload: OfflineMarksBatchRequest,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return save_offline_marks(db, current_user, test_id, payload)


@router.post("/{test_id}/send-marks-whatsapp", response_model=SendTestMarksWhatsAppResponse)
def notify_test_marks_whatsapp(
    test_id: int,
    payload: SendTestMarksWhatsAppRequest,
    current_user: User = Depends(require_roles(UserRole.SUPER_ADMIN, UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    return send_test_marks_on_whatsapp(db, current_user, test_id, payload)
