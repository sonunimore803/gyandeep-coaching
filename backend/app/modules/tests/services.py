from collections import defaultdict
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import json

from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.dependencies import ensure_class_access, get_scoped_classes
from app.modules.settings.models import CoachingSetting
from app.modules.students.models import ApprovalStatus, Student
from app.modules.students.services import validate_class_name
from app.modules.tests.models import Test, TestAttempt, TestQuestion
from app.modules.tests.schemas import (
    ComparativeGraphPoint,
    OfflineMarksBatchRequest,
    ReportCardTestItem,
    SendTestMarksWhatsAppRequest,
    StartTestResponse,
    StudentQuestionOut,
    StudentReportCardOut,
    StudentTestItemOut,
    SubjectStrengthItem,
    SubmitTestRequest,
    SubmitTestResponse,
    TestCreateRequest,
    TestResultRowOut,
    TestResultsPageOut,
    TestSummaryOut,
    TestUpdateRequest,
)
from app.modules.users.models import User, UserRole
from app.modules.whatsapp.schemas import WhatsAppBulkSendResponse
from app.modules.whatsapp.services import (
    _resolve_template_and_coaching,
    dispatch_to_students,
)

COMPLETED_STATUSES = {"submitted", "auto_submitted", "graded"}


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _grade_answers(
    test: Test,
    answers: dict[str, str],
) -> tuple[int, int, Decimal]:
    correct = 0
    wrong = 0
    for q in test.questions:
        chosen = answers.get(str(q.id))
        if chosen and chosen == q.correct_option:
            correct += 1
        elif chosen:
            wrong += 1
    marks = Decimal(correct) * test.marks_per_question
    return correct, wrong, marks


def _finalize_if_expired(db: Session, test: Test, attempt: TestAttempt) -> bool:
    if attempt.status != "in_progress" or not test.duration_minutes:
        return False
    deadline = _ensure_utc(attempt.started_at) + timedelta(minutes=test.duration_minutes)
    now = datetime.now(timezone.utc)
    if now < deadline:
        return False

    saved = json.loads(attempt.answers_json) if attempt.answers_json else {}
    correct, wrong, marks = _grade_answers(test, saved)
    attempt.correct_count = correct
    attempt.wrong_count = wrong
    attempt.marks_obtained = marks
    attempt.submitted_at = deadline
    attempt.status = "auto_submitted"
    db.add(attempt)
    db.commit()
    db.refresh(attempt)
    return True


def _compute_ranks(attempts: list[TestAttempt]) -> dict[int, int]:
    """Compute standard competition ranks (1, 2, 2, 4) by student_id for completed attempts."""
    graded = [
        a for a in attempts
        if a.status in COMPLETED_STATUSES and a.marks_obtained is not None
    ]
    graded.sort(key=lambda a: float(a.marks_obtained or 0), reverse=True)
    ranks: dict[int, int] = {}
    last_score = None
    current_rank = 0
    for idx, att in enumerate(graded, start=1):
        score = float(att.marks_obtained or 0)
        if last_score is None or score < last_score:
            current_rank = idx
            last_score = score
        ranks[att.student_id] = current_rank
    return ranks


def _serialize_test_summary(test: Test) -> TestSummaryOut:
    creator_name = "Gyandeep Faculty"
    if test.creator:
        suffix = f" ({test.creator.title_prefix})" if test.creator.title_prefix else ""
        creator_name = f"{test.creator.full_name}{suffix}"

    graded_marks = [
        float(a.marks_obtained)
        for a in test.attempts
        if a.status in COMPLETED_STATUSES and a.marks_obtained is not None
    ]
    avg = round(sum(graded_marks) / len(graded_marks), 2) if graded_marks else None

    return TestSummaryOut(
        id=test.id,
        title=test.title,
        class_name=test.class_name,
        subject=test.subject,
        test_type=test.test_type,
        duration_minutes=test.duration_minutes,
        marks_per_question=float(test.marks_per_question),
        total_marks=float(test.total_marks),
        scheduled_at=test.scheduled_at,
        is_published=test.is_published,
        question_count=len(test.questions),
        attempted_count=len(graded_marks),
        class_average=avg,
        created_by_name=creator_name,
        created_at=test.created_at,
    )


def create_test(
    db: Session,
    current_user: User,
    payload: TestCreateRequest,
) -> TestSummaryOut:
    validate_class_name(payload.class_name)
    ensure_class_access(db, current_user, payload.class_name)

    test = Test(
        title=payload.title.strip(),
        class_name=payload.class_name,
        subject=payload.subject.strip(),
        test_type=payload.test_type,
        duration_minutes=payload.duration_minutes if payload.test_type == "online_mcq" else None,
        marks_per_question=Decimal(str(round(payload.marks_per_question, 2))),
        total_marks=Decimal(str(round(payload.total_marks or 0, 2))),
        scheduled_at=payload.scheduled_at,
        is_published=payload.is_published,
        created_by=current_user.id,
    )
    db.add(test)
    db.flush()

    if payload.test_type == "online_mcq":
        for idx, q in enumerate(payload.questions, start=1):
            db.add(
                TestQuestion(
                    test_id=test.id,
                    question_text=q.question_text.strip(),
                    option_a=q.option_a.strip(),
                    option_b=q.option_b.strip(),
                    option_c=q.option_c.strip(),
                    option_d=q.option_d.strip(),
                    correct_option=q.correct_option,
                    order_index=idx,
                )
            )

    db.commit()
    created = (
        db.query(Test)
        .options(
            joinedload(Test.creator),
            joinedload(Test.questions),
            joinedload(Test.attempts),
        )
        .filter(Test.id == test.id)
        .first()
    )
    return _serialize_test_summary(created)


def list_tests_for_staff(
    db: Session,
    current_user: User,
    *,
    class_name: str | None = None,
    test_type: str | None = None,
) -> list[TestSummaryOut]:
    scoped = get_scoped_classes(db, current_user)
    if class_name:
        validate_class_name(class_name)
        ensure_class_access(db, current_user, class_name)

    query = db.query(Test).options(
        joinedload(Test.creator),
        joinedload(Test.questions),
        joinedload(Test.attempts),
    )
    if class_name:
        query = query.filter(Test.class_name == class_name)
    elif scoped is not None:
        if not scoped:
            return []
        query = query.filter(Test.class_name.in_(scoped))

    if test_type:
        query = query.filter(Test.test_type == test_type)

    tests = query.order_by(Test.created_at.desc(), Test.id.desc()).all()
    return [_serialize_test_summary(t) for t in tests]


def update_test(
    db: Session,
    current_user: User,
    test_id: int,
    payload: TestUpdateRequest,
) -> TestSummaryOut:
    test = (
        db.query(Test)
        .options(
            joinedload(Test.creator),
            joinedload(Test.questions),
            joinedload(Test.attempts),
        )
        .filter(Test.id == test_id)
        .first()
    )
    if not test:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test not found.")
    ensure_class_access(db, current_user, test.class_name)

    if payload.title is not None:
        test.title = payload.title.strip()
    if payload.subject is not None:
        test.subject = payload.subject.strip()
    if payload.duration_minutes is not None and test.test_type == "online_mcq":
        test.duration_minutes = payload.duration_minutes
    if payload.scheduled_at is not None:
        test.scheduled_at = payload.scheduled_at
    if payload.is_published is not None:
        test.is_published = payload.is_published

    db.add(test)
    db.commit()
    db.refresh(test)
    return _serialize_test_summary(test)


def delete_test(db: Session, current_user: User, test_id: int) -> None:
    test = db.get(Test, test_id)
    if not test:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test not found.")
    ensure_class_access(db, current_user, test.class_name)
    db.delete(test)
    db.commit()


def get_test_results_page(
    db: Session,
    current_user: User,
    test_id: int,
) -> TestResultsPageOut:
    test = (
        db.query(Test)
        .options(
            joinedload(Test.creator),
            joinedload(Test.questions),
            joinedload(Test.attempts),
        )
        .filter(Test.id == test_id)
        .first()
    )
    if not test:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test not found.")

    ensure_class_access(db, current_user, test.class_name)

    # Finalize any expired online attempts before computing class average & ranks
    for att in list(test.attempts):
        _finalize_if_expired(db, test, att)
    db.refresh(test)

    students = (
        db.query(Student)
        .filter(
            Student.class_name == test.class_name,
            Student.approval_status == ApprovalStatus.APPROVED.value,
            Student.is_active.is_(True),
        )
        .order_by(Student.student_name.asc())
        .all()
    )

    attempt_by_student = {a.student_id: a for a in test.attempts}
    ranks = _compute_ranks(test.attempts)
    total_marks_f = float(test.total_marks)

    rows: list[TestResultRowOut] = []
    graded_scores: list[float] = []

    for s in students:
        att = attempt_by_student.get(s.id)
        if att and att.status in COMPLETED_STATUSES and att.marks_obtained is not None:
            score = float(att.marks_obtained)
            graded_scores.append(score)
            pct = round((score / total_marks_f) * 100, 2) if total_marks_f > 0 else 0.0
            rows.append(
                TestResultRowOut(
                    student_id=s.id,
                    registration_no=s.registration_no,
                    student_name=s.student_name,
                    parent_name=s.parent_name,
                    parent_whatsapp=s.parent_whatsapp,
                    status=att.status,
                    marks_obtained=score,
                    total_marks=total_marks_f,
                    percentage=pct,
                    rank=ranks.get(s.id),
                    correct_count=att.correct_count,
                    wrong_count=att.wrong_count,
                    remarks=att.remarks,
                    submitted_at=att.submitted_at,
                )
            )
        else:
            rows.append(
                TestResultRowOut(
                    student_id=s.id,
                    registration_no=s.registration_no,
                    student_name=s.student_name,
                    parent_name=s.parent_name,
                    parent_whatsapp=s.parent_whatsapp,
                    status=att.status if att else "not_attempted",
                    marks_obtained=None,
                    total_marks=total_marks_f,
                    percentage=None,
                    rank=None,
                    correct_count=None,
                    wrong_count=None,
                    remarks=att.remarks if att else None,
                    submitted_at=None,
                )
            )

    rows.sort(
        key=lambda r: (
            0 if r.rank is not None else 1,
            r.rank if r.rank is not None else 999999,
            r.student_name.lower(),
        )
    )

    avg = round(sum(graded_scores) / len(graded_scores), 2) if graded_scores else None
    highest = max(graded_scores) if graded_scores else None
    lowest = min(graded_scores) if graded_scores else None

    return TestResultsPageOut(
        test=_serialize_test_summary(test),
        graded_count=len(graded_scores),
        total_students=len(students),
        class_average=avg,
        highest_marks=highest,
        lowest_marks=lowest,
        rows=rows,
    )


def save_offline_marks(
    db: Session,
    current_user: User,
    test_id: int,
    payload: OfflineMarksBatchRequest,
) -> TestResultsPageOut:
    test = db.get(Test, test_id)
    if not test:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test not found.")
    ensure_class_access(db, current_user, test.class_name)

    if test.test_type != "offline_paper":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Manual marks entry is only allowed for offline paper tests.",
        )

    total_marks_f = float(test.total_marks)
    now = datetime.now(timezone.utc)

    for entry in payload.entries:
        if entry.marks_obtained > total_marks_f:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Marks ({entry.marks_obtained}) cannot exceed total marks ({total_marks_f}).",
            )
        student = db.get(Student, entry.student_id)
        if not student or student.class_name != test.class_name:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Student ID {entry.student_id} does not belong to Class {test.class_name}.",
            )

        att = (
            db.query(TestAttempt)
            .filter(TestAttempt.test_id == test.id, TestAttempt.student_id == student.id)
            .first()
        )
        if not att:
            att = TestAttempt(test_id=test.id, student_id=student.id, started_at=now)
        att.marks_obtained = Decimal(str(round(entry.marks_obtained, 2)))
        att.remarks = entry.remarks.strip() if entry.remarks and entry.remarks.strip() else None
        att.submitted_at = now
        att.status = "graded"
        db.add(att)

    db.commit()
    return get_test_results_page(db, current_user, test_id)


def send_test_marks_on_whatsapp(
    db: Session,
    current_user: User,
    test_id: int,
    payload: SendTestMarksWhatsAppRequest,
) -> WhatsAppBulkSendResponse:
    results = get_test_results_page(db, current_user, test_id)
    graded_rows = [r for r in results.rows if r.marks_obtained is not None]

    if payload.student_id is not None:
        target_rows = [r for r in graded_rows if r.student_id == payload.student_id]
        if not target_rows:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Marks are not yet recorded for this student.",
            )
    elif payload.send_all:
        target_rows = graded_rows
        if not target_rows:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No graded student marks available to send for this test.",
            )
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Specify student_id or set send_all=true.",
        )

    target_ids = [r.student_id for r in target_rows]
    students = (
        db.query(Student)
        .options(joinedload(Student.fee_plan), joinedload(Student.payments))
        .filter(Student.id.in_(target_ids))
        .all()
    )
    student_by_id = {s.id: s for s in students}
    ordered_students = [student_by_id[sid] for sid in target_ids if sid in student_by_id]

    per_student_vars: dict[int, dict[str, str]] = {}
    for r in target_rows:
        marks_str = f"{r.marks_obtained:g}"
        total_str = f"{r.total_marks:g}"
        per_student_vars[r.student_id] = {
            "marks": marks_str,
            "total_marks": total_str,
            "rank": f"#{r.rank}" if r.rank else "N/A",
            "percentage": f"{r.percentage:.1f}%" if r.percentage is not None else "N/A",
            "subject": results.test.subject,
            "test_title": results.test.title,
        }

    template_body, meta_name, coaching_name = _resolve_template_and_coaching(
        db,
        "test_marks",
        payload.override_body,
    )

    return dispatch_to_students(
        db,
        current_user,
        students=ordered_students,
        template_key="test_marks",
        template_body=template_body,
        meta_template_name=meta_name,
        coaching_name=coaching_name,
        per_student_vars=per_student_vars,
    )


# ----------------- Student Portal Operations -----------------

def _get_approved_student(current_user: User) -> Student:
    if current_user.role != UserRole.STUDENT.value or not current_user.student_profile:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Student account required.")
    return current_user.student_profile


def list_student_tests(db: Session, current_user: User) -> list[StudentTestItemOut]:
    student = _get_approved_student(current_user)
    tests = (
        db.query(Test)
        .options(joinedload(Test.questions), joinedload(Test.attempts))
        .filter(Test.class_name == student.class_name, Test.is_published.is_(True))
        .order_by(Test.created_at.desc(), Test.id.desc())
        .all()
    )

    items: list[StudentTestItemOut] = []
    for t in tests:
        my_att = next((a for a in t.attempts if a.student_id == student.id), None)
        if my_att:
            _finalize_if_expired(db, t, my_att)
        db.refresh(t)

        ranks = _compute_ranks(t.attempts)
        graded_scores = [
            float(a.marks_obtained)
            for a in t.attempts
            if a.status in COMPLETED_STATUSES and a.marks_obtained is not None
        ]
        avg = round(sum(graded_scores) / len(graded_scores), 2) if graded_scores else None
        total_f = float(t.total_marks)
        marks_f = float(my_att.marks_obtained) if my_att and my_att.marks_obtained is not None else None
        pct = round((marks_f / total_f) * 100, 2) if marks_f is not None and total_f > 0 else None

        items.append(
            StudentTestItemOut(
                id=t.id,
                title=t.title,
                subject=t.subject,
                class_name=t.class_name,
                test_type=t.test_type,
                duration_minutes=t.duration_minutes,
                marks_per_question=float(t.marks_per_question),
                total_marks=total_f,
                question_count=len(t.questions),
                scheduled_at=t.scheduled_at,
                attempt_status=my_att.status if my_att else "not_started",
                marks_obtained=marks_f,
                percentage=pct,
                rank=ranks.get(student.id) if my_att and my_att.status in COMPLETED_STATUSES else None,
                class_average=avg if my_att and my_att.status in COMPLETED_STATUSES else None,
                correct_count=my_att.correct_count if my_att else None,
                wrong_count=my_att.wrong_count if my_att else None,
                remarks=my_att.remarks if my_att else None,
                submitted_at=my_att.submitted_at if my_att else None,
            )
        )
    return items


def start_online_test_attempt(
    db: Session,
    current_user: User,
    test_id: int,
) -> StartTestResponse:
    student = _get_approved_student(current_user)
    test = (
        db.query(Test)
        .options(joinedload(Test.questions))
        .filter(Test.id == test_id)
        .first()
    )
    if not test:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test not found.")
    if test.class_name != student.class_name:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This test belongs to another class.",
        )
    if not test.is_published:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Test is not published yet.")
    if test.test_type != "online_mcq":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only online MCQ tests can be attempted in the portal.",
        )

    attempt = (
        db.query(TestAttempt)
        .filter(TestAttempt.test_id == test.id, TestAttempt.student_id == student.id)
        .first()
    )
    now = datetime.now(timezone.utc)
    if attempt:
        _finalize_if_expired(db, test, attempt)
        if attempt.status in COMPLETED_STATUSES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You have already submitted this test.",
            )
    else:
        attempt = TestAttempt(
            test_id=test.id,
            student_id=student.id,
            started_at=now,
            answers_json="{}",
            status="in_progress",
        )
        db.add(attempt)
        db.commit()
        db.refresh(attempt)

    duration = test.duration_minutes or 30
    deadline = _ensure_utc(attempt.started_at) + timedelta(minutes=duration)
    remaining_seconds = max(int((deadline - now).total_seconds()), 1)
    saved_answers = json.loads(attempt.answers_json) if attempt.answers_json else {}

    return StartTestResponse(
        test_id=test.id,
        title=test.title,
        subject=test.subject,
        class_name=test.class_name,
        duration_minutes=duration,
        marks_per_question=float(test.marks_per_question),
        total_marks=float(test.total_marks),
        started_at=attempt.started_at,
        remaining_seconds=remaining_seconds,
        saved_answers=saved_answers,
        questions=[
            StudentQuestionOut(
                id=q.id,
                order_index=q.order_index,
                question_text=q.question_text,
                option_a=q.option_a,
                option_b=q.option_b,
                option_c=q.option_c,
                option_d=q.option_d,
            )
            for q in test.questions
        ],
    )


def submit_online_test_attempt(
    db: Session,
    current_user: User,
    test_id: int,
    payload: SubmitTestRequest,
) -> SubmitTestResponse:
    student = _get_approved_student(current_user)
    test = (
        db.query(Test)
        .options(joinedload(Test.questions))
        .filter(Test.id == test_id)
        .first()
    )
    if not test:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test not found.")
    if test.class_name != student.class_name:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    attempt = (
        db.query(TestAttempt)
        .filter(TestAttempt.test_id == test.id, TestAttempt.student_id == student.id)
        .first()
    )
    if not attempt:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please start the test before submitting.",
        )

    if attempt.status in COMPLETED_STATUSES:
        total_f = float(test.total_marks)
        marks_f = float(attempt.marks_obtained or 0)
        return SubmitTestResponse(
            test_id=test.id,
            title=test.title,
            status=attempt.status,
            correct_count=attempt.correct_count or 0,
            wrong_count=attempt.wrong_count or 0,
            total_questions=len(test.questions),
            marks_obtained=marks_f,
            total_marks=total_f,
            percentage=round((marks_f / total_f) * 100, 2) if total_f > 0 else 0.0,
        )

    now = datetime.now(timezone.utc)
    duration = test.duration_minutes or 30
    deadline = _ensure_utc(attempt.started_at) + timedelta(minutes=duration)
    is_expired = now > deadline
    final_status = "auto_submitted" if (payload.auto_submitted or is_expired) else "submitted"

    clean_answers = {str(k): str(v) for k, v in payload.answers.items()}
    correct, wrong, marks = _grade_answers(test, clean_answers)

    attempt.answers_json = json.dumps(clean_answers)
    attempt.correct_count = correct
    attempt.wrong_count = wrong
    attempt.marks_obtained = marks
    attempt.submitted_at = now
    attempt.status = final_status
    db.add(attempt)
    db.commit()

    total_f = float(test.total_marks)
    marks_f = float(marks)
    return SubmitTestResponse(
        test_id=test.id,
        title=test.title,
        status=final_status,
        correct_count=correct,
        wrong_count=wrong,
        total_questions=len(test.questions),
        marks_obtained=marks_f,
        total_marks=total_f,
        percentage=round((marks_f / total_f) * 100, 2) if total_f > 0 else 0.0,
    )


def list_student_results(db: Session, current_user: User) -> list[StudentTestItemOut]:
    all_tests = list_student_tests(db, current_user)
    return [t for t in all_tests if t.attempt_status in COMPLETED_STATUSES and t.marks_obtained is not None]


def build_student_report_card(db: Session, student: Student) -> StudentReportCardOut:
    tests = (
        db.query(Test)
        .options(joinedload(Test.questions), joinedload(Test.attempts))
        .filter(Test.class_name == student.class_name)
        .all()
    )

    # Compute class totals per classmate for overall class rank
    classmate_totals: dict[int, float] = defaultdict(float)
    test_history: list[ReportCardTestItem] = []

    for test in tests:
        for att in list(test.attempts):
            _finalize_if_expired(db, test, att)
        db.refresh(test)

        completed = [
            a for a in test.attempts
            if a.status in COMPLETED_STATUSES and a.marks_obtained is not None
        ]
        if not completed:
            continue

        for a in completed:
            classmate_totals[a.student_id] += float(a.marks_obtained or 0)

        my_att = next((a for a in completed if a.student_id == student.id), None)
        if not my_att:
            continue

        scores = [float(a.marks_obtained or 0) for a in completed]
        class_avg = round(sum(scores) / len(scores), 2)
        ranks = _compute_ranks(completed)
        marks_f = float(my_att.marks_obtained or 0)
        total_f = float(test.total_marks)
        test_dt = _ensure_utc(my_att.submitted_at or test.scheduled_at or test.created_at)

        test_history.append(
            ReportCardTestItem(
                test_id=test.id,
                title=test.title,
                subject=test.subject,
                test_type=test.test_type,
                marks_obtained=marks_f,
                total_marks=total_f,
                class_average=class_avg,
                diff_vs_class_avg=round(marks_f - class_avg, 2),
                rank=ranks.get(student.id),
                total_participants=len(completed),
                remarks=my_att.remarks,
                test_date=test_dt,
            )
        )

    test_history.sort(key=lambda item: (item.test_date, item.test_id))

    # Overall competition rank among classmates who took >= 1 test
    overall_rank: int | None = None
    total_ranked = len(classmate_totals)
    if student.id in classmate_totals:
        sorted_totals = sorted(classmate_totals.items(), key=lambda kv: kv[1], reverse=True)
        last_score = None
        curr_rank = 0
        for idx, (sid, score) in enumerate(sorted_totals, start=1):
            if last_score is None or score < last_score:
                curr_rank = idx
                last_score = score
            if sid == student.id:
                overall_rank = curr_rank
                break

    total_scored = round(sum(t.marks_obtained for t in test_history), 2)
    total_max = round(sum(t.total_marks for t in test_history), 2)
    class_avg_total = round(sum(t.class_average for t in test_history), 2)
    rel_diff = round(total_scored - class_avg_total, 2)
    avg_diff_per_test = round(rel_diff / len(test_history), 2) if test_history else 0.0

    # Subject-wise strength analysis
    by_subject: dict[str, list[ReportCardTestItem]] = defaultdict(list)
    for item in test_history:
        by_subject[item.subject].append(item)

    subject_strengths: list[SubjectStrengthItem] = []
    strong_subjects: list[str] = []
    weak_subjects: list[str] = []

    for subj, items in sorted(by_subject.items(), key=lambda kv: kv[0].lower()):
        s_total = round(sum(i.marks_obtained for i in items), 2)
        c_total = round(sum(i.class_average for i in items), 2)
        m_total = round(sum(i.total_marks for i in items), 2)
        s_avg = round(s_total / len(items), 2)
        c_avg = round(c_total / len(items), 2)
        diff = round(s_avg - c_avg, 2)
        is_strong = s_avg >= c_avg
        label = "Strong Subject" if is_strong else "Weak / Needs Focus"
        if is_strong:
            strong_subjects.append(subj)
        else:
            weak_subjects.append(subj)

        subject_strengths.append(
            SubjectStrengthItem(
                subject=subj,
                tests_count=len(items),
                student_avg=s_avg,
                class_avg=c_avg,
                student_total=s_total,
                class_avg_total=c_total,
                max_total=m_total,
                diff_vs_class_avg=diff,
                is_strong=is_strong,
                strength_label=label,
            )
        )

    # Weekly, Monthly, and Yearly comparative graph series
    weekly_buckets: dict[tuple[int, int], list[ReportCardTestItem]] = defaultdict(list)
    monthly_buckets: dict[tuple[int, int], list[ReportCardTestItem]] = defaultdict(list)
    for item in test_history:
        iso_year, iso_week, _ = item.test_date.isocalendar()
        weekly_buckets[(iso_year, iso_week)].append(item)
        monthly_buckets[(item.test_date.year, item.test_date.month)].append(item)

    weekly_graph: list[ComparativeGraphPoint] = []
    for (iso_y, iso_w), items in sorted(weekly_buckets.items()):
        monday = datetime.fromisocalendar(iso_y, iso_w, 1)
        ym = round(sum(i.marks_obtained for i in items), 2)
        ca = round(sum(i.class_average for i in items), 2)
        mm = round(sum(i.total_marks for i in items), 2)
        weekly_graph.append(
            ComparativeGraphPoint(
                label=f"Wk {monday.strftime('%d %b')}",
                sublabel=f"{len(items)} test(s)",
                your_marks=ym,
                class_avg=ca,
                max_marks=mm,
                diff=round(ym - ca, 2),
                tests_count=len(items),
            )
        )

    monthly_graph: list[ComparativeGraphPoint] = []
    for (yr, mo), items in sorted(monthly_buckets.items()):
        dt = datetime(yr, mo, 1)
        ym = round(sum(i.marks_obtained for i in items), 2)
        ca = round(sum(i.class_average for i in items), 2)
        mm = round(sum(i.total_marks for i in items), 2)
        monthly_graph.append(
            ComparativeGraphPoint(
                label=dt.strftime("%b %Y"),
                sublabel=f"{len(items)} test(s)",
                your_marks=ym,
                class_avg=ca,
                max_marks=mm,
                diff=round(ym - ca, 2),
                tests_count=len(items),
            )
        )

    yearly_graph: list[ComparativeGraphPoint] = [
        ComparativeGraphPoint(
            label=item.subject,
            sublabel=item.title,
            your_marks=item.marks_obtained,
            class_avg=item.class_average,
            max_marks=item.total_marks,
            diff=item.diff_vs_class_avg,
            tests_count=1,
        )
        for item in test_history
    ]

    coaching = db.query(CoachingSetting).first()
    coaching_name = coaching.coaching_name if coaching else settings.APP_NAME
    academic_year = coaching.academic_year if coaching else "2026-27"

    return StudentReportCardOut(
        student_id=student.id,
        registration_no=student.registration_no,
        student_name=student.student_name,
        class_name=student.class_name,
        parent_name=student.parent_name,
        parent_whatsapp=student.parent_whatsapp,
        school_name=student.school_name,
        coaching_name=coaching_name,
        academic_year=academic_year,
        total_tests_taken=len(test_history),
        total_marks_scored=total_scored,
        total_max_marks=total_max,
        class_avg_total_marks=class_avg_total,
        relative_diff_vs_class_avg=rel_diff,
        avg_diff_per_test=avg_diff_per_test,
        overall_class_rank=overall_rank,
        total_ranked_students=total_ranked,
        strong_subjects=strong_subjects,
        weak_subjects=weak_subjects,
        subject_strengths=subject_strengths,
        weekly_graph=weekly_graph,
        monthly_graph=monthly_graph,
        yearly_graph=yearly_graph,
        test_history=test_history,
    )


def get_student_report_card(
    db: Session,
    current_user: User,
    student_id: int,
) -> StudentReportCardOut:
    student = db.get(Student, student_id)
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found.")

    if current_user.role == UserRole.STUDENT.value:
        if not current_user.student_profile or current_user.student_profile.id != student.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    else:
        ensure_class_access(db, current_user, student.class_name)

    return build_student_report_card(db, student)
