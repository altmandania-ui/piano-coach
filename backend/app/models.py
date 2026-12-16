import secrets
from datetime import date, datetime, timezone

from pydantic import NaiveDatetime
from sqlalchemy import UniqueConstraint
from sqlmodel import Field, SQLModel


def _now() -> datetime:
    return datetime.now(timezone.utc)


def new_family_code() -> str:
    """A short code the teacher gives a family so the student/parent can link their account."""
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O, 1/I lookalikes
    return "".join(secrets.choice(alphabet) for _ in range(6))


class StudentBase(SQLModel):
    """What the teacher fills in when she onboards a new student."""
    name: str = Field(min_length=1, max_length=80)
    level: str | None = Field(default=None, max_length=40)  # e.g. "מתחיל", "שנה שנייה"
    age: int | None = Field(default=None, ge=3, le=99)
    parent_name: str | None = Field(default=None, max_length=80)
    parent_phone: str | None = Field(default=None, max_length=30)
    notes: str | None = Field(default=None, max_length=1000)  # goals, background, anything to remember
    lesson_minutes: int = Field(default=45, ge=15, le=180)  # length of the weekly lesson (timetable)
    lesson_price: int | None = Field(default=None, ge=0, le=5000)  # ₪ per lesson; empty = the studio's default
    practice_goal_days: int = Field(default=4, ge=1, le=7)  # weekly practice goal, in days


class StudentUpdate(SQLModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    level: str | None = Field(default=None, max_length=40)
    age: int | None = Field(default=None, ge=3, le=99)
    parent_name: str | None = Field(default=None, max_length=80)
    parent_phone: str | None = Field(default=None, max_length=30)
    notes: str | None = Field(default=None, max_length=1000)
    lesson_minutes: int | None = Field(default=None, ge=15, le=180)
    lesson_price: int | None = Field(default=None, ge=0, le=5000)
    practice_goal_days: int | None = Field(default=None, ge=1, le=7)


class Student(StudentBase, table=True):
    id: int | None = Field(default=None, primary_key=True)
    family_code: str = Field(default_factory=new_family_code, unique=True, index=True)
    created_at: datetime = Field(default_factory=_now)


class User(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    email: str = Field(unique=True, index=True)
    name: str
    role: str  # teacher | student | parent
    password_hash: str
    student_id: int | None = Field(default=None, foreign_key="student.id")  # for role=student
    created_at: datetime = Field(default_factory=_now)


class ParentLink(SQLModel, table=True):
    parent_user_id: int = Field(foreign_key="user.id", primary_key=True)
    student_id: int = Field(foreign_key="student.id", primary_key=True)


class AuthToken(SQLModel, table=True):
    token: str = Field(primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    created_at: datetime = Field(default_factory=_now)


class AssignmentBase(SQLModel):
    student_id: int = Field(foreign_key="student.id")
    piece_title: str
    notes: str | None = None  # teacher instructions, e.g. "bars 1-16, hands separately"
    book: str | None = None  # where the piece is, e.g. "פסנתר לילדים 2"
    pages: str | None = None  # free text, e.g. "12" or "12–13"


class AssignmentUpdate(SQLModel):
    piece_title: str | None = None
    notes: str | None = None
    book: str | None = None
    pages: str | None = None


class Assignment(AssignmentBase, table=True):
    id: int | None = Field(default=None, primary_key=True)
    reference_midi_path: str | None = None  # the score the recordings are compared against
    score_image_path: str | None = None  # a photo of the page, so the student opens the right one
    created_at: datetime = Field(default_factory=_now)


class PracticeSession(SQLModel, table=True):
    """One recording a student made in the app, plus the analysis result."""

    id: int | None = Field(default=None, primary_key=True)
    student_id: int = Field(foreign_key="student.id")
    assignment_id: int | None = Field(default=None, foreign_key="assignment.id")
    homework_id: int | None = Field(default=None, foreign_key="homeworktask.id")  # the homework step practised
    audio_path: str
    duration_seconds: float | None = None
    status: str = "pending"  # pending | analyzed | failed
    summary: str | None = None  # human-readable summary for the teacher
    mistakes_json: str | None = None  # list of detected mistakes (JSON)
    analysis_json: str | None = None  # full AnalysisResult (JSON): accuracy, tempo, suggestions...
    accuracy_percent: float | None = None
    tempo_percent: float | None = None
    mode: str | None = None  # None: ordinary practice | "concert": one run-through, judged for the stage
    created_at: datetime = Field(default_factory=_now)


# ---------- lessons, homework and the yearly programme ----------
# Times are local Israel time (Asia/Jerusalem), stored without a timezone.


class LessonBase(SQLModel):
    starts_at: NaiveDatetime  # local Israel time
    duration_minutes: int = 45
    learned: str | None = None  # what was covered: seen by the student and parents


class Lesson(LessonBase, table=True):
    id: int | None = Field(default=None, primary_key=True)
    student_id: int = Field(foreign_key="student.id", index=True)
    status: str = "scheduled"  # scheduled | done | cancelled_by_teacher | cancelled_early | cancelled_late
    private_note: str | None = None  # the teacher's own note, never shown to families
    # Lesson recording (teacher only) and its AI summary, which the teacher reviews before anything is saved.
    recording_path: str | None = None
    summary_status: str | None = None  # None | draft | no_key | failed | approved
    summary_draft_json: str | None = None  # LessonDraft from the AI, until the teacher approves it
    summary_error: str | None = None
    needs_json: str | None = None  # what the student needs, as the teacher approved it (list of strings)
    created_at: datetime = Field(default_factory=_now)


class HomeworkTask(SQLModel, table=True):
    """A small, concrete practice step with a goal in correct repetitions, not minutes."""

    id: int | None = Field(default=None, primary_key=True)
    student_id: int = Field(foreign_key="student.id", index=True)
    lesson_id: int | None = Field(default=None, foreign_key="lesson.id")
    assignment_id: int | None = Field(default=None, foreign_key="assignment.id")
    title: str  # e.g. "תיבות 5–8, יד ימין, לאט"
    bar_from: int | None = None
    bar_to: int | None = None
    tempo_bpm: int | None = None
    hand: str | None = Field(default=None, max_length=30)  # e.g. "יד ימין", "יד שמאל", "שתי ידיים"
    directions: str | None = Field(default=None, max_length=600)  # the teacher's instructions to the student
    due_at: NaiveDatetime | None = None  # local Israel time
    goal_reps: int = 3
    done_reps: int = 0
    completed: bool = False
    created_at: datetime = Field(default_factory=_now)


class ProgramItem(SQLModel, table=True):
    """One line of a student's yearly learning programme."""

    id: int | None = Field(default=None, primary_key=True)
    student_id: int = Field(foreign_key="student.id", index=True)
    title: str
    kind: str = "piece"  # piece | technique | theory | performance
    term: str | None = None  # e.g. "סמסטר א", "עד חנוכה"
    status: str = "planned"  # planned | in_progress | done
    notes: str | None = None
    position: int = 0
    created_at: datetime = Field(default_factory=_now)


# ---------- timetable ----------
# Weekdays: 0=Sunday … 6=Saturday. Times: minutes from midnight, local Israel time.


class AvailabilityWindow(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    student_id: int = Field(foreign_key="student.id", index=True)
    weekday: int
    start_min: int
    end_min: int


class TeacherHours(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    weekday: int
    start_min: int
    end_min: int


class ScheduleSettings(SQLModel, table=True):
    id: int = Field(default=1, primary_key=True)  # a single row
    year_start: date | None = None
    year_end: date | None = None
    buffer_minutes: int = 0


class Holiday(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    name: str
    start_date: date
    end_date: date


class WeeklySlot(SQLModel, table=True):
    """A student's fixed weekly lesson time, as approved by the teacher."""

    id: int | None = Field(default=None, primary_key=True)
    student_id: int = Field(foreign_key="student.id", unique=True)
    weekday: int
    start_min: int
    duration: int
    locked: bool = False  # set by hand: the solver keeps it


# ---------- billing: tracking only, no real payments ----------


class StudioSettings(SQLModel, table=True):
    id: int = Field(default=1, primary_key=True)  # a single row
    default_lesson_price: int = 150  # ₪, for students without their own price
    address: str | None = None  # where lessons happen, shown to families with map links
    address_note: str | None = None  # e.g. "קומה 2, הדלת השמאלית"


class Charge(SQLModel, table=True):
    """What a lesson costs the family. Exists only for lessons that are charged: held, or cancelled on the day.
    The amount is fixed when the charge is made, so a later price change doesn't rewrite history."""

    id: int | None = Field(default=None, primary_key=True)
    lesson_id: int = Field(foreign_key="lesson.id", unique=True)
    student_id: int = Field(foreign_key="student.id", index=True)
    amount: int
    created_at: datetime = Field(default_factory=_now)


class Payment(SQLModel, table=True):
    """Money the teacher received, recorded by hand."""

    id: int | None = Field(default=None, primary_key=True)
    student_id: int = Field(foreign_key="student.id", index=True)
    amount: int
    paid_on: date
    method: str = "cash"  # cash | bit | transfer | other
    note: str | None = None
    created_at: datetime = Field(default_factory=_now)


# ---------- messages between the teacher and a student's family ----------


class Message(SQLModel, table=True):
    """One message in a student's conversation. The teacher, the student and their parents all see it."""

    id: int | None = Field(default=None, primary_key=True)
    student_id: int = Field(foreign_key="student.id", index=True)
    sender_id: int = Field(foreign_key="user.id")
    body: str
    created_at: datetime = Field(default_factory=_now)


class MessageRead(SQLModel, table=True):
    """How far each person has read each conversation, for unread badges."""

    user_id: int = Field(foreign_key="user.id", primary_key=True)
    student_id: int = Field(foreign_key="student.id", primary_key=True)
    last_read_id: int = 0


# ---------- reminders through the phone's calendar ----------


class CalendarFeed(SQLModel, table=True):
    """A private calendar link per user. Lessons and practice reminders reach the phone's own calendar,
    whose alerts do the reminding: no app needs to be open and nothing is sent from a server."""

    user_id: int = Field(foreign_key="user.id", primary_key=True)
    token: str = Field(unique=True, index=True)  # the secret in the link; resetting it cuts off old links
    lesson_alarm_minutes: int | None = 60  # alert before each lesson; None = no alert
    practice_days: str = ""  # weekdays for a practice reminder, "0,2,4" (0 = Sunday)
    practice_time: str | None = None  # "17:30", local Israel time
    created_at: datetime = Field(default_factory=_now)


MOODS = ("great", "happy", "tired", "confused", "hard")  # how practising felt, as the child marks it


class PracticeMood(SQLModel, table=True):
    """How practising felt on one day, in the child's own words: one face per day, the latest choice wins."""

    __table_args__ = (UniqueConstraint("student_id", "day"),)

    id: int | None = Field(default=None, primary_key=True)
    student_id: int = Field(foreign_key="student.id", index=True)
    day: date  # local Israel date
    mood: str = Field(max_length=20)
    updated_at: datetime = Field(default_factory=_now)
