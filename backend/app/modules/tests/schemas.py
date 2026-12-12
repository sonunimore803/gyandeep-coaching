from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field, model_validator

from app.modules.whatsapp.schemas import WhatsAppBulkSendResponse

ClassNameLiteral = Literal["5th", "6th", "7th", "8th", "9th", "10th"]
TestTypeLiteral = Literal["online_mcq", "offline_paper"]
OptionLiteral = Literal["A", "B", "C", "D"]


class QuestionInput(BaseModel):
    question_text: str = Field(..., min_length=2, max_length=2000)
    option_a: str = Field(..., min_length=1, max_length=500)
    option_b: str = Field(..., min_length=1, max_length=500)
    option_c: str = Field(..., min_length=1, max_length=500)
    option_d: str = Field(..., min_length=1, max_length=500)
    correct_option: OptionLiteral


class TestCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    class_name: ClassNameLiteral
    subject: str = Field(..., min_length=2, max_length=60)
    test_type: TestTypeLiteral
    duration_minutes: int | None = Field(None, ge=1, le=240)
    marks_per_question: float = Field(1.0, gt=0, le=100)
    total_marks: float | None = Field(None, gt=0, le=1000)
    scheduled_at: datetime | None = None
    is_published: bool = True
    questions: list[QuestionInput] = []

    @model_validator(mode="after")
    def validate_test_definition(self):
        if self.test_type == "online_mcq":
            if not self.duration_minutes:
                raise ValueError("duration_minutes is required for online MCQ tests.")
            if not self.questions:
                raise ValueError("At least one MCQ question is required for online MCQ tests.")
            self.total_marks = round(len(self.questions) * self.marks_per_question, 2)
        else:
            if not self.total_marks or self.total_marks <= 0:
                raise ValueError("total_marks is required for offline paper tests.")
        return self


class TestUpdateRequest(BaseModel):
    title: str | None = Field(None, min_length=2, max_length=160)
    subject: str | None = Field(None, min_length=2, max_length=60)
    duration_minutes: int | None = Field(None, ge=1, le=240)
    scheduled_at: datetime | None = None
    is_published: bool | None = None


class TestSummaryOut(BaseModel):
    id: int
    title: str
    class_name: str
    subject: str
    test_type: str
    duration_minutes: int | None
    marks_per_question: float
    total_marks: float
    scheduled_at: datetime | None
    is_published: bool
    question_count: int
    attempted_count: int
    class_average: float | None = None
    created_by_name: str
    created_at: datetime


class StudentQuestionOut(BaseModel):
    id: int
    order_index: int
    question_text: str
    option_a: str
    option_b: str
    option_c: str
    option_d: str


class StartTestResponse(BaseModel):
    test_id: int
    title: str
    subject: str
    class_name: str
    duration_minutes: int
    marks_per_question: float
    total_marks: float
    started_at: datetime
    remaining_seconds: int
    saved_answers: dict[str, str] = {}
    questions: list[StudentQuestionOut]


class SubmitTestRequest(BaseModel):
    answers: dict[str, OptionLiteral] = {}
    auto_submitted: bool = False


class SubmitTestResponse(BaseModel):
    test_id: int
    title: str
    status: str
    correct_count: int
    wrong_count: int
    total_questions: int
    marks_obtained: float
    total_marks: float
    percentage: float


class OfflineMarkEntry(BaseModel):
    student_id: int
    marks_obtained: float = Field(..., ge=0)
    remarks: str | None = Field(None, max_length=255)


class OfflineMarksBatchRequest(BaseModel):
    entries: list[OfflineMarkEntry]


class TestResultRowOut(BaseModel):
    student_id: int
    registration_no: str
    student_name: str
    parent_name: str
    parent_whatsapp: str
    status: str
    marks_obtained: float | None = None
    total_marks: float
    percentage: float | None = None
    rank: int | None = None
    correct_count: int | None = None
    wrong_count: int | None = None
    remarks: str | None = None
    submitted_at: datetime | None = None


class TestResultsPageOut(BaseModel):
    test: TestSummaryOut
    graded_count: int
    total_students: int
    class_average: float | None = None
    highest_marks: float | None = None
    lowest_marks: float | None = None
    rows: list[TestResultRowOut]


class StudentTestItemOut(BaseModel):
    id: int
    title: str
    subject: str
    class_name: str
    test_type: str
    duration_minutes: int | None
    marks_per_question: float
    total_marks: float
    question_count: int
    scheduled_at: datetime | None
    attempt_status: str  # not_started | in_progress | submitted | auto_submitted | graded
    marks_obtained: float | None = None
    percentage: float | None = None
    rank: int | None = None
    class_average: float | None = None
    correct_count: int | None = None
    wrong_count: int | None = None
    remarks: str | None = None
    submitted_at: datetime | None = None


class SendTestMarksWhatsAppRequest(BaseModel):
    student_id: int | None = None
    send_all: bool = False
    override_body: str | None = Field(None, max_length=2000)


class SendTestMarksWhatsAppResponse(WhatsAppBulkSendResponse):
    pass
