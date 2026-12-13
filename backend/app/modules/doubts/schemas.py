from datetime import datetime
from pydantic import BaseModel, Field


class DoubtCreateRequest(BaseModel):
    subject: str = Field(..., min_length=2, max_length=60)
    question_text: str = Field(..., min_length=5, max_length=3000)


class DoubtAnswerRequest(BaseModel):
    answer_text: str = Field(..., min_length=2, max_length=4000)


class DoubtOut(BaseModel):
    id: int
    student_id: int
    student_name: str
    class_name: str
    subject: str
    question_text: str
    answer_text: str | None = None
    answered_by_name: str | None = None
    status: str
    created_at: datetime
    answered_at: datetime | None = None
