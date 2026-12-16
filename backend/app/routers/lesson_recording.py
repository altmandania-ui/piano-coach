"""Recording a whole lesson, the AI draft of its summary, and what each student needs.

Lesson recordings are for the teacher only: families see the approved summary, never the audio.
"""

import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlmodel import Session

from app import config, storage
from app.auth import require_teacher
from app.db import get_session
from app.models import Lesson, Student, User
from app.services import lesson_summary
from app.services.lesson_summary import LessonDraft
from app.services.needs import StudentNeeds, class_needs, student_needs

router = APIRouter(tags=["lesson recording"])


class RecordingState(BaseModel):
    lesson_id: int
    student_id: int
    student_name: str
    starts_at: datetime
    has_recording: bool
    summary_status: str | None
    draft: LessonDraft | None
    error: str | None
    ai_available: bool


def _lesson(session: Session, lesson_id: int) -> Lesson:
    lesson = session.get(Lesson, lesson_id)
    if not lesson:
        raise HTTPException(404, "השיעור לא נמצא")
    return lesson


def _state(session: Session, lesson: Lesson) -> RecordingState:
    student = session.get(Student, lesson.student_id)
    draft = LessonDraft.model_validate_json(lesson.summary_draft_json) if lesson.summary_draft_json else None
    return RecordingState(lesson_id=lesson.id, student_id=lesson.student_id, student_name=student.name if student else "",
                          starts_at=lesson.starts_at, has_recording=bool(lesson.recording_path),
                          summary_status=lesson.summary_status, draft=draft, error=lesson.summary_error,
                          ai_available=config.gemini_api_key() is not None)


@router.get("/lessons/{lesson_id}/recording", response_model=RecordingState)
def recording_state(lesson_id: int, _: User = Depends(require_teacher), session: Session = Depends(get_session)):
    return _state(session, _lesson(session, lesson_id))


@router.post("/lessons/{lesson_id}/recording", response_model=RecordingState)
async def upload_lesson_recording(lesson_id: int, audio: UploadFile = File(...), _: User = Depends(require_teacher),
                                  session: Session = Depends(get_session)):
    """Store the lesson's audio and ask the AI for a draft summary (kept as a draft until approved)."""
    lesson = _lesson(session, lesson_id)
    suffix = Path(audio.filename or "").suffix or ".webm"
    path = storage.UPLOAD_DIR / f"lesson-{uuid.uuid4().hex}{suffix}"
    path.write_bytes(await audio.read())
    if lesson.recording_path:
        Path(lesson.recording_path).unlink(missing_ok=True)  # a new take replaces the old one
    lesson.recording_path = str(path)
    lesson.summary_draft_json = None
    session.add(lesson)
    session.commit()
    await run_in_threadpool(lesson_summary.draft_summary, session, lesson)
    session.refresh(lesson)
    return _state(session, lesson)


@router.post("/lessons/{lesson_id}/summary/retry", response_model=RecordingState)
async def retry_summary(lesson_id: int, _: User = Depends(require_teacher), session: Session = Depends(get_session)):
    lesson = _lesson(session, lesson_id)
    if not lesson.recording_path:
        raise HTTPException(400, "אין הקלטה לשיעור הזה")
    await run_in_threadpool(lesson_summary.draft_summary, session, lesson)
    session.refresh(lesson)
    return _state(session, lesson)


@router.post("/lessons/{lesson_id}/summary/approve", response_model=RecordingState)
def approve_summary(lesson_id: int, draft: LessonDraft, _: User = Depends(require_teacher),
                    session: Session = Depends(get_session)):
    """The teacher's edited summary: saved to the lesson log, homework added, needs kept for the needs card."""
    lesson = _lesson(session, lesson_id)
    if lesson.summary_status == "approved":
        raise HTTPException(400, "הסיכום של השיעור הזה כבר אושר")
    lesson_summary.approve(session, lesson, draft)
    session.refresh(lesson)
    return _state(session, lesson)


@router.get("/lessons/{lesson_id}/recording/audio")
def lesson_audio(lesson_id: int, _: User = Depends(require_teacher), session: Session = Depends(get_session)):
    lesson = _lesson(session, lesson_id)
    if not lesson.recording_path or not Path(lesson.recording_path).exists():
        raise HTTPException(404, "אין הקלטה לשיעור הזה")
    return FileResponse(lesson.recording_path)


@router.get("/students/{student_id}/needs", response_model=StudentNeeds)
def needs_for_student(student_id: int, _: User = Depends(require_teacher), session: Session = Depends(get_session)):
    student = session.get(Student, student_id)
    if not student:
        raise HTTPException(404, "התלמיד/ה לא נמצא/ה")
    return student_needs(session, student, datetime.now(timezone.utc))


@router.get("/needs", response_model=list[StudentNeeds])
def needs_for_class(_: User = Depends(require_teacher), session: Session = Depends(get_session)):
    return class_needs(session, datetime.now(timezone.utc))
