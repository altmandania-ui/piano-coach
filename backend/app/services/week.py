"""The week at a glance, for the student and their family: practice days, streak, homework,
the last lesson, and how each piece sounds now compared with the first recording."""

from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from pydantic import BaseModel
from sqlmodel import Session, select

from app.models import Assignment, HomeworkTask, Lesson, PracticeMood, PracticeSession, Student

ISRAEL = ZoneInfo("Asia/Jerusalem")


class Day(BaseModel):
    date: date
    practised: bool
    recordings: int
    mood: str | None = None  # the face the child picked that day


class BeforeAfter(BaseModel):
    assignment_id: int
    piece_title: str
    first_session_id: int
    first_at: datetime
    first_accuracy: float
    latest_session_id: int
    latest_at: datetime
    latest_accuracy: float


class Week(BaseModel):
    days: list[Day]  # Sunday to Saturday of this week
    practice_days: int
    practice_goal_days: int  # the teacher's weekly goal, in days
    streak: int  # consecutive days with a recording, ending today (or yesterday, if today hasn't started)
    homework_open: int
    homework_reps_done: int
    homework_reps_goal: int
    last_lesson_at: datetime | None
    last_lesson_learned: str | None
    next_lesson_at: datetime | None
    progress: list[BeforeAfter]


def _local_day(dt: datetime) -> date:
    dt = dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(ISRAEL).date()


def week_summary(session: Session, student: Student, now: datetime) -> Week:
    today = _local_day(now)
    sunday = today - timedelta(days=(today.weekday() + 1) % 7)  # Python: Monday=0, so Sunday=6

    recordings = session.exec(select(PracticeSession).where(PracticeSession.student_id == student.id)
                              .order_by(PracticeSession.created_at)).all()
    per_day: dict[date, int] = {}
    for r in recordings:
        d = _local_day(r.created_at)
        per_day[d] = per_day.get(d, 0) + 1

    moods = {m.day: m.mood for m in session.exec(select(PracticeMood).where(
        PracticeMood.student_id == student.id, PracticeMood.day >= sunday, PracticeMood.day <= sunday + timedelta(days=6)))}
    days = [Day(date=sunday + timedelta(days=i), practised=(sunday + timedelta(days=i)) in per_day,
                recordings=per_day.get(sunday + timedelta(days=i), 0), mood=moods.get(sunday + timedelta(days=i)))
            for i in range(7)]

    streak, cursor = 0, today if today in per_day else today - timedelta(days=1)
    while cursor in per_day:
        streak += 1
        cursor -= timedelta(days=1)

    open_tasks = session.exec(select(HomeworkTask).where(HomeworkTask.student_id == student.id,
                                                         HomeworkTask.completed == False)).all()  # noqa: E712

    local_now = now.astimezone(ISRAEL).replace(tzinfo=None)  # lessons are stored in local time
    lessons = session.exec(select(Lesson).where(Lesson.student_id == student.id).order_by(Lesson.starts_at)).all()
    past = [lsn for lsn in lessons if lsn.learned and lsn.starts_at <= local_now]
    upcoming = [lsn for lsn in lessons if lsn.status == "scheduled" and lsn.starts_at > local_now]

    titles = {a.id: a.piece_title for a in session.exec(select(Assignment).where(Assignment.student_id == student.id))}
    progress = []
    for assignment_id, title in titles.items():
        scored = [r for r in recordings if r.assignment_id == assignment_id and r.accuracy_percent is not None]
        if len(scored) >= 2:
            first, latest = scored[0], scored[-1]
            progress.append(BeforeAfter(
                assignment_id=assignment_id, piece_title=title,
                first_session_id=first.id, first_at=first.created_at, first_accuracy=first.accuracy_percent,
                latest_session_id=latest.id, latest_at=latest.created_at, latest_accuracy=latest.accuracy_percent))

    return Week(
        days=days, practice_days=sum(d.practised for d in days),
        practice_goal_days=student.practice_goal_days, streak=streak,
        homework_open=len(open_tasks),
        homework_reps_done=sum(min(t.done_reps, t.goal_reps) for t in open_tasks),
        homework_reps_goal=sum(t.goal_reps for t in open_tasks),
        last_lesson_at=past[-1].starts_at if past else None,
        last_lesson_learned=past[-1].learned if past else None,
        next_lesson_at=upcoming[0].starts_at if upcoming else None,
        progress=progress,
    )
