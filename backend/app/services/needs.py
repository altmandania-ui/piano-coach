"""What each student needs right now: one card per student, and the class sorted by who needs attention.

Everything here is already in the app; this only brings it together and ranks it:
practice gaps, homework not started, bars that keep going wrong, concert readiness,
and what the teacher wrote down as needs after the last recorded lesson.
"""

import json
from datetime import datetime, timedelta, timezone
from typing import Literal

from pydantic import BaseModel
from sqlmodel import Session, select

from app.models import HomeworkTask, Lesson, PracticeSession, Student
from app.services.reports import student_report

Severity = Literal["high", "medium", "low"]
WEIGHT = {"high": 3, "medium": 2, "low": 1}


class Need(BaseModel):
    kind: str  # quiet | homework | recurring | concert | lesson
    severity: Severity
    text: str
    tab: str | None = None  # which tab of the student page shows the details


class StudentNeeds(BaseModel):
    student_id: int
    student_name: str
    attention: int  # higher = needs the teacher sooner
    needs: list[Need]


def _utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _bars(bars: list[int]) -> str:
    return ("תיבה " if len(bars) == 1 else "תיבות ") + ", ".join(map(str, bars))


def student_needs(session: Session, student: Student, now: datetime) -> StudentNeeds:
    needs: list[Need] = []

    recordings = session.exec(select(PracticeSession).where(PracticeSession.student_id == student.id)
                              .order_by(PracticeSession.created_at.desc())).all()
    if not recordings:
        needs.append(Need(kind="quiet", severity="high", text="עוד לא הקליט/ה אף פעם", tab="recordings"))
    else:
        days = (now - _utc(recordings[0].created_at)).days
        if days >= 14:
            needs.append(Need(kind="quiet", severity="high", text=f"לא הקליט/ה {days} ימים", tab="recordings"))
        elif days >= 7:
            needs.append(Need(kind="quiet", severity="medium", text=f"לא הקליט/ה {days} ימים", tab="recordings"))

    for task in session.exec(select(HomeworkTask).where(HomeworkTask.student_id == student.id,
                                                        HomeworkTask.completed == False)).all():  # noqa: E712
        if task.done_reps == 0 and now - _utc(task.created_at) >= timedelta(days=7):
            needs.append(Need(kind="homework", severity="medium", text=f"לא התחיל/ה: {task.title}", tab="homework"))

    for piece in student_report(session, student)["pieces"]:
        if piece["recurring_problem_bars"]:
            needs.append(Need(kind="recurring", severity="medium", tab="recordings",
                              text=f"{piece['piece_title']}: {_bars(piece['recurring_problem_bars'])} חוזרות בכמה הקלטות"))

    concert = next((json.loads(r.analysis_json).get("concert") for r in recordings
                    if r.mode == "concert" and r.analysis_json), None)
    if concert and concert.get("level") in ("almost", "not_yet"):
        needs.append(Need(kind="concert", severity="low", tab="recordings",
                          text=f"מוכנות להופעה {concert['score']} מתוך 100: {concert['headline']}"))

    last = session.exec(select(Lesson).where(Lesson.student_id == student.id, Lesson.needs_json != None)  # noqa: E711
                        .order_by(Lesson.starts_at.desc())).first()
    if last:
        for item in json.loads(last.needs_json):
            needs.append(Need(kind="lesson", severity="medium", text=f"מהשיעור האחרון: {item}", tab="lessons"))

    needs.sort(key=lambda n: -WEIGHT[n.severity])
    return StudentNeeds(student_id=student.id, student_name=student.name,
                        attention=sum(WEIGHT[n.severity] for n in needs), needs=needs)


def class_needs(session: Session, now: datetime) -> list[StudentNeeds]:
    students = session.exec(select(Student)).all()
    rows = [student_needs(session, s, now) for s in students]
    # The most urgent single need decides first ("never recorded" beats three small things), then the total.
    return sorted(rows, key=lambda r: (-max((WEIGHT[n.severity] for n in r.needs), default=0), -r.attention, r.student_name))
