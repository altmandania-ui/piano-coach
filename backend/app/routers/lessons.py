"""Lesson log, homework steps and the yearly learning programme.

The teacher writes everything. Students and parents read, and can tick off homework repetitions.
"""

from datetime import datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, NaiveDatetime
from sqlmodel import Session, select

from app.auth import current_user, ensure_can_view, require_teacher
from app.db import get_session
from app.services import billing, drills
from app.models import HomeworkTask, Lesson, PracticeSession, ProgramItem, Student, User

router = APIRouter(tags=["lessons"])

LessonStatus = Literal["scheduled", "done", "cancelled_by_teacher", "cancelled_early", "cancelled_late"]


def _get_or_404(session: Session, model, item_id: int, what: str):
    item = session.get(model, item_id)
    if not item:
        raise HTTPException(404, f"{what} לא נמצא")
    return item


def _student_exists(session: Session, student_id: int) -> None:
    if not session.get(Student, student_id):
        raise HTTPException(404, "התלמיד/ה לא נמצא/ה")


# ---------- lessons ----------

class LessonIn(BaseModel):
    starts_at: NaiveDatetime  # local Israel time
    duration_minutes: int = Field(45, ge=15, le=180)
    learned: str | None = None
    private_note: str | None = None
    status: LessonStatus = "scheduled"


class LessonPatch(BaseModel):
    starts_at: NaiveDatetime | None = None
    duration_minutes: int | None = Field(None, ge=15, le=180)
    learned: str | None = None
    private_note: str | None = None
    status: LessonStatus | None = None


class LessonOut(BaseModel):
    id: int
    student_id: int
    starts_at: datetime
    duration_minutes: int
    status: str
    learned: str | None
    private_note: str | None  # only filled in for the teacher
    homework: list[HomeworkTask]


def _lesson_out(session: Session, lesson: Lesson, user: User) -> LessonOut:
    homework = session.exec(select(HomeworkTask).where(HomeworkTask.lesson_id == lesson.id)).all()
    return LessonOut(
        id=lesson.id, student_id=lesson.student_id, starts_at=lesson.starts_at,
        duration_minutes=lesson.duration_minutes, status=lesson.status, learned=lesson.learned,
        private_note=lesson.private_note if user.role == "teacher" else None, homework=list(homework),
    )


@router.get("/students/{student_id}/lessons", response_model=list[LessonOut])
def list_lessons(student_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)):
    ensure_can_view(session, user, student_id)
    lessons = session.exec(
        select(Lesson).where(Lesson.student_id == student_id).order_by(Lesson.starts_at.desc())
    ).all()
    return [_lesson_out(session, lesson, user) for lesson in lessons]


@router.post("/students/{student_id}/lessons", response_model=LessonOut, status_code=201)
def create_lesson(student_id: int, data: LessonIn, user: User = Depends(require_teacher),
                  session: Session = Depends(get_session)):
    _student_exists(session, student_id)
    # Logging a lesson on a day the timetable already has one: fill in that lesson instead of adding a twin.
    day_start = data.starts_at.replace(hour=0, minute=0, second=0, microsecond=0)
    planned = session.exec(select(Lesson).where(
        Lesson.student_id == student_id, Lesson.status == "scheduled",
        Lesson.starts_at >= day_start, Lesson.starts_at < day_start + timedelta(days=1))).first()
    if planned and data.status != "scheduled":
        lesson = planned
        for key, value in data.model_dump(exclude={"starts_at", "duration_minutes"}).items():
            setattr(lesson, key, value)
    else:
        lesson = Lesson(student_id=student_id, **data.model_dump())
    session.add(lesson)
    session.flush()
    billing.sync_charge(session, lesson)
    session.commit()
    session.refresh(lesson)
    return _lesson_out(session, lesson, user)


@router.patch("/lessons/{lesson_id}", response_model=LessonOut)
def update_lesson(lesson_id: int, data: LessonPatch, user: User = Depends(require_teacher),
                  session: Session = Depends(get_session)):
    lesson = _get_or_404(session, Lesson, lesson_id, "השיעור")
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(lesson, key, value)
    session.add(lesson)
    billing.sync_charge(session, lesson)
    session.commit()
    session.refresh(lesson)
    return _lesson_out(session, lesson, user)


@router.delete("/lessons/{lesson_id}", status_code=204)
def delete_lesson(lesson_id: int, _: User = Depends(require_teacher), session: Session = Depends(get_session)):
    lesson = _get_or_404(session, Lesson, lesson_id, "השיעור")
    for task in session.exec(select(HomeworkTask).where(HomeworkTask.lesson_id == lesson_id)).all():
        task.lesson_id = None  # keep the homework, just detach it
        session.add(task)
    billing.remove_charge(session, lesson_id)
    session.delete(lesson)
    session.commit()


# ---------- homework ----------

class HomeworkIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    lesson_id: int | None = None
    assignment_id: int | None = None
    bar_from: int | None = Field(None, ge=1)
    bar_to: int | None = Field(None, ge=1)
    tempo_bpm: int | None = Field(None, ge=20, le=300)
    goal_reps: int = Field(3, ge=1, le=50)
    hand: str | None = Field(None, max_length=30)
    directions: str | None = Field(None, max_length=600)
    due_at: NaiveDatetime | None = None  # local Israel time


class HomeworkPatch(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=200)
    goal_reps: int | None = Field(None, ge=1, le=50)
    done_reps: int | None = Field(None, ge=0, le=100)
    completed: bool | None = None
    tempo_bpm: int | None = Field(None, ge=20, le=300)
    hand: str | None = Field(None, max_length=30)
    directions: str | None = Field(None, max_length=600)
    due_at: NaiveDatetime | None = None  # local Israel time


@router.get("/students/{student_id}/homework", response_model=list[HomeworkTask])
def list_homework(student_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)):
    ensure_can_view(session, user, student_id)
    return session.exec(
        select(HomeworkTask).where(HomeworkTask.student_id == student_id)
        .order_by(HomeworkTask.completed, HomeworkTask.created_at.desc())
    ).all()


@router.post("/students/{student_id}/homework", response_model=HomeworkTask, status_code=201)
def create_homework(student_id: int, data: HomeworkIn, _: User = Depends(require_teacher),
                    session: Session = Depends(get_session)):
    _student_exists(session, student_id)
    if data.lesson_id and _get_or_404(session, Lesson, data.lesson_id, "השיעור").student_id != student_id:
        raise HTTPException(400, "השיעור שייך לתלמיד/ה אחר/ת")
    task = HomeworkTask(student_id=student_id, **data.model_dump())
    session.add(task)
    session.commit()
    session.refresh(task)
    return task


@router.patch("/homework/{task_id}", response_model=HomeworkTask)
def update_homework(task_id: int, data: HomeworkPatch, user: User = Depends(current_user),
                    session: Session = Depends(get_session)):
    task = _get_or_404(session, HomeworkTask, task_id, "התרגיל")
    ensure_can_view(session, user, task.student_id)
    changes = data.model_dump(exclude_unset=True)
    if user.role != "teacher" and set(changes) - {"done_reps", "completed"}:
        raise HTTPException(403, "רק המורה יכולה לשנות את התרגיל עצמו")
    for key, value in changes.items():
        setattr(task, key, value)
    if "done_reps" in changes and "completed" not in changes:
        task.completed = task.done_reps >= task.goal_reps
    session.add(task)
    session.commit()
    session.refresh(task)
    return task


@router.delete("/homework/{task_id}", status_code=204)
def delete_homework(task_id: int, _: User = Depends(require_teacher), session: Session = Depends(get_session)):
    session.delete(_get_or_404(session, HomeworkTask, task_id, "התרגיל"))
    session.commit()


@router.post("/sessions/{session_id}/drill", response_model=HomeworkTask, status_code=201)
def drill_from_recording(session_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)):
    """'Fix this spot': turn the bars a recording got wrong into a focused homework step."""
    practice = _get_or_404(session, PracticeSession, session_id, "ההקלטה")
    ensure_can_view(session, user, practice.student_id)
    if user.role == "parent":
        raise HTTPException(403, "התלמיד/ה או המורה יוצרים תרגול ממוקד")
    return drills.drill_from_recording(session, practice)


# ---------- yearly programme ----------

ProgramKind = Literal["piece", "technique", "theory", "performance"]
ProgramStatus = Literal["planned", "in_progress", "done"]


class ProgramIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    kind: ProgramKind = "piece"
    term: str | None = None
    status: ProgramStatus = "planned"
    notes: str | None = None


class ProgramPatch(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=200)
    kind: ProgramKind | None = None
    term: str | None = None
    status: ProgramStatus | None = None
    notes: str | None = None
    position: int | None = None


@router.get("/students/{student_id}/program", response_model=list[ProgramItem])
def list_program(student_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)):
    ensure_can_view(session, user, student_id)
    return session.exec(
        select(ProgramItem).where(ProgramItem.student_id == student_id)
        .order_by(ProgramItem.position, ProgramItem.id)
    ).all()


@router.post("/students/{student_id}/program", response_model=ProgramItem, status_code=201)
def create_program_item(student_id: int, data: ProgramIn, _: User = Depends(require_teacher),
                        session: Session = Depends(get_session)):
    _student_exists(session, student_id)
    count = len(session.exec(select(ProgramItem.id).where(ProgramItem.student_id == student_id)).all())
    item = ProgramItem(student_id=student_id, position=count, **data.model_dump())
    session.add(item)
    session.commit()
    session.refresh(item)
    return item


@router.patch("/program/{item_id}", response_model=ProgramItem)
def update_program_item(item_id: int, data: ProgramPatch, _: User = Depends(require_teacher),
                        session: Session = Depends(get_session)):
    item = _get_or_404(session, ProgramItem, item_id, "הפריט")
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(item, key, value)
    session.add(item)
    session.commit()
    session.refresh(item)
    return item


@router.delete("/program/{item_id}", status_code=204)
def delete_program_item(item_id: int, _: User = Depends(require_teacher), session: Session = Depends(get_session)):
    session.delete(_get_or_404(session, ProgramItem, item_id, "הפריט"))
    session.commit()
