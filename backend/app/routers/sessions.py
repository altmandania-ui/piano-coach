import json
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlmodel import Session, select

from app.analysis import analyze_recording
from app.db import get_session
from app.models import PracticeSession, Student

UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads"

router = APIRouter(prefix="/sessions", tags=["practice sessions"])


@router.post("", response_model=PracticeSession, status_code=201)
async def upload_recording(
    student_id: int = Form(...),
    assignment_id: int | None = Form(None),
    audio: UploadFile = File(...),
    session: Session = Depends(get_session),
):
    """The student app uploads a recording; we store it and run the analysis."""
    if not session.get(Student, student_id):
        raise HTTPException(404, "Student not found")

    suffix = Path(audio.filename or "").suffix or ".webm"
    path = UPLOAD_DIR / f"{uuid.uuid4().hex}{suffix}"
    path.write_bytes(await audio.read())

    practice = PracticeSession(student_id=student_id, assignment_id=assignment_id, audio_path=str(path))
    try:
        result = analyze_recording(path)
        practice.summary = result.summary
        practice.mistakes_json = json.dumps(result.to_dict()["mistakes"])
        practice.status = "analyzed"
    except Exception as exc:  # keep the recording even if analysis fails
        practice.status = "failed"
        practice.summary = f"Analysis failed: {exc}"

    session.add(practice)
    session.commit()
    session.refresh(practice)
    return practice


@router.get("", response_model=list[PracticeSession])
def list_sessions(student_id: int | None = None, session: Session = Depends(get_session)):
    query = select(PracticeSession).order_by(PracticeSession.created_at.desc())
    if student_id is not None:
        query = query.where(PracticeSession.student_id == student_id)
    return session.exec(query).all()
