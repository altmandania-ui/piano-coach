import json
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from sqlmodel import Session, select

from app import storage
from app.analysis import analyze_recording
from app.auth import current_user, ensure_can_view, visible_student_ids
from app.db import get_session
from app.models import Assignment, PracticeSession, Student, User
from app.services.concert import readiness
from app.services.practice_report import Report, build_report

router = APIRouter(prefix="/sessions", tags=["practice sessions"])


@router.post("", response_model=PracticeSession, status_code=201)
async def upload_recording(
    student_id: int = Form(...),
    assignment_id: int | None = Form(None),
    mode: str | None = Form(None),
    audio: UploadFile = File(...),
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
):
    """The student app uploads a recording; we store it and analyse it against the score."""
    ensure_can_view(session, user, student_id)
    if mode not in (None, "practice", "concert"):
        raise HTTPException(422, "סוג הקלטה לא מוכר")
    if not session.get(Student, student_id):
        raise HTTPException(404, "התלמיד/ה לא נמצא/ה")
    reference: Path | None = None
    if assignment_id is not None:
        assignment = session.get(Assignment, assignment_id)
        if not assignment or assignment.student_id != student_id:
            raise HTTPException(404, "התרגיל לא נמצא אצל התלמיד/ה הזה/ו")
        if assignment.reference_midi_path:
            reference = Path(assignment.reference_midi_path)

    suffix = Path(audio.filename or "").suffix or ".webm"
    path = storage.UPLOAD_DIR / f"{uuid.uuid4().hex}{suffix}"
    path.write_bytes(await audio.read())

    practice = PracticeSession(student_id=student_id, assignment_id=assignment_id, audio_path=str(path),
                               mode="concert" if mode == "concert" else None)
    try:
        # Analysis takes a few seconds of CPU; run it off the event loop.
        result = await run_in_threadpool(analyze_recording, path, reference)
        data = result.to_dict()
        if practice.mode == "concert":
            data["concert"] = readiness(data)
        practice.summary = result.summary
        practice.mistakes_json = json.dumps(data["mistakes"])
        practice.analysis_json = json.dumps(data)
        practice.accuracy_percent = result.accuracy_percent
        practice.tempo_percent = result.tempo_percent
        practice.duration_seconds = result.duration_seconds
        practice.status = "analyzed"
    except Exception as exc:  # keep the recording even if analysis fails
        practice.status = "failed"
        practice.summary = f"הניתוח נכשל: {exc}"

    session.add(practice)
    session.commit()
    session.refresh(practice)
    return practice


@router.get("", response_model=list[PracticeSession])
def list_sessions(
    student_id: int | None = None,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
):
    query = select(PracticeSession).order_by(PracticeSession.created_at.desc())
    if student_id is not None:
        ensure_can_view(session, user, student_id)
        query = query.where(PracticeSession.student_id == student_id)
    elif (allowed := visible_student_ids(session, user)) is not None:
        query = query.where(PracticeSession.student_id.in_(allowed))
    return session.exec(query).all()


@router.get("/{session_id}/audio")
def recording_audio(session_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)):
    """Play a practice recording back: for the student, their family and the teacher."""
    practice = session.get(PracticeSession, session_id)
    if not practice:
        raise HTTPException(404, "ההקלטה לא נמצאה")
    ensure_can_view(session, user, practice.student_id)
    if not Path(practice.audio_path).exists():
        raise HTTPException(404, "קובץ ההקלטה לא נמצא")
    return FileResponse(practice.audio_path, headers={"Cache-Control": "private, max-age=3600"})


@router.get("/{session_id}/report", response_model=Report)
def practice_report(session_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)):
    """The summary for the student and the reports for the parent and the teacher, from one recording."""
    practice = session.get(PracticeSession, session_id)
    if not practice:
        raise HTTPException(404, "ההקלטה לא נמצאה")
    ensure_can_view(session, user, practice.student_id)
    return build_report(session, practice, datetime.now(timezone.utc))
