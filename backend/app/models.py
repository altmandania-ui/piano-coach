from datetime import datetime, timezone

from sqlmodel import Field, SQLModel


def _now() -> datetime:
    return datetime.now(timezone.utc)


class StudentBase(SQLModel):
    name: str
    level: str | None = None  # e.g. "beginner", "grade 3"


class Student(StudentBase, table=True):
    id: int | None = Field(default=None, primary_key=True)
    created_at: datetime = Field(default_factory=_now)


class AssignmentBase(SQLModel):
    student_id: int = Field(foreign_key="student.id")
    piece_title: str
    notes: str | None = None  # teacher instructions, e.g. "bars 1-16, hands separately"


class Assignment(AssignmentBase, table=True):
    id: int | None = Field(default=None, primary_key=True)
    reference_midi_path: str | None = None  # the score the recordings are compared against
    created_at: datetime = Field(default_factory=_now)


class PracticeSession(SQLModel, table=True):
    """One recording a student made in the app, plus the analysis result."""

    id: int | None = Field(default=None, primary_key=True)
    student_id: int = Field(foreign_key="student.id")
    assignment_id: int | None = Field(default=None, foreign_key="assignment.id")
    audio_path: str
    duration_seconds: float | None = None
    status: str = "pending"  # pending | analyzed | failed
    summary: str | None = None  # human-readable summary for the teacher
    mistakes_json: str | None = None  # list of detected mistakes (JSON)
    analysis_json: str | None = None  # full AnalysisResult (JSON): accuracy, tempo, suggestions...
    accuracy_percent: float | None = None
    tempo_percent: float | None = None
    created_at: datetime = Field(default_factory=_now)
