from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field

ClassNameLiteral = Literal["5th", "6th", "7th", "8th", "9th", "10th"]


class AnnouncementCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=160)
    body: str = Field(..., min_length=5, max_length=3000)
    target_class: ClassNameLiteral | None = None
    priority: Literal["normal", "important"] = "normal"


class AnnouncementOut(BaseModel):
    id: int
    title: str
    body: str
    target_class: str | None
    priority: str
    author_name: str
    author_role: str
    created_at: datetime
