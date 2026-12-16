"""The teacher's home screen: today's lessons, recent recordings, and who has gone quiet."""

import json
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from pydantic import BaseModel
from sqlmodel import Session, select

from app.models import Assignment, Lesson, PracticeSession, Student

ISRAEL = ZoneInfo("Asia/Jerusalem")
RECENT_DAYS = 7  # recordings from the last week are "new"; no recording in a week is "quiet"


class TodayLesson(BaseModel):
    lesson_id: int
    student_id: int
    student_name: str
    starts_at: datetime  # local Israel time, like every lesson
    duration_minutes: int
    status: str


class RecentRecording(BaseModel):
    session_id: int
    student_id: int
    student_name: str
    piece_title: str
    created_at: datetime  # UTC
    accuracy_percent: float | None
    problem_bars: int


class QuietStudent(BaseModel):
    student_id: int
    student_name: str
    days_since: int | None  # None: never recorded


class Today(BaseModel):
    date: str
    lessons: list[TodayLesson]
    recent_recordings: list[RecentRecording]
    quiet_students: list[QuietStudent]


def _utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)  # SQLite hands datetimes back without a zone


def today_view(session: Session, now: datetime) -> Today:
    local = now.astimezone(ISRAEL)
    day_start = datetime.combine(local.date(), datetime.min.time())
    students = {s.id: s for s in session.exec(select(Student)).all()}

    lessons = session.exec(
        select(Lesson).where(Lesson.starts_at >= day_start, Lesson.starts_at < day_start + timedelta(days=1))
        .order_by(Lesson.starts_at)
    ).all()

    recordings = session.exec(
        select(PracticeSession).where(PracticeSession.status == "analyzed").order_by(PracticeSession.created_at.desc())
    ).all()
    titles = {a.id: a.piece_title for a in session.exec(select(Assignment)).all()}
    since = now - timedelta(days=RECENT_DAYS)
    recent = [r for r in recordings if _utc(r.created_at) >= since][:8]

    last_recording: dict[int, datetime] = {}
    for r in recordings:  # newest first, so the first one seen per student is the latest
        last_recording.setdefault(r.student_id, _utc(r.created_at))
    quiet = []
    for sid, s in sorted(students.items(), key=lambda kv: kv[1].name):
        last = last_recording.get(sid)
        if last is None or last < since:
            quiet.append(QuietStudent(student_id=sid, student_name=s.name,
                                      days_since=(now - last).days if last else None))

    return Today(
        date=local.date().isoformat(),
        lessons=[TodayLesson(lesson_id=l.id, student_id=l.student_id, student_name=students[l.student_id].name,
                             starts_at=l.starts_at, duration_minutes=l.duration_minutes, status=l.status)
                 for l in lessons if l.student_id in students],
        recent_recordings=[RecentRecording(
            session_id=r.id, student_id=r.student_id, student_name=students[r.student_id].name,
            piece_title=titles.get(r.assignment_id, "תרגול חופשי"), created_at=_utc(r.created_at),
            accuracy_percent=r.accuracy_percent,
            problem_bars=len(json.loads(r.analysis_json or "{}").get("problem_bars") or []),
        ) for r in recent if r.student_id in students],
        quiet_students=quiet,
    )
