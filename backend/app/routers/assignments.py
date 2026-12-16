import uuid
from pathlib import Path

import mido
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlmodel import Session

from app.auth import current_user, ensure_can_view, require_teacher
from app.db import get_session
from app.models import Assignment, AssignmentUpdate, User
from app import storage

router = APIRouter(prefix="/assignments", tags=["assignments"])


@router.post("/{assignment_id}/reference", response_model=Assignment)
async def upload_reference_score(
    assignment_id: int,
    midi: UploadFile = File(...),
    _: User = Depends(require_teacher),
    session: Session = Depends(get_session),
):
    """The teacher attaches the piece's score as a MIDI file; recordings are compared against it."""
    assignment = session.get(Assignment, assignment_id)
    if not assignment:
        raise HTTPException(404, "התרגיל לא נמצא")

    path = storage.UPLOAD_DIR / f"score-{uuid.uuid4().hex}.mid"
    path.write_bytes(await midi.read())
    try:
        mido.MidiFile(str(path))
    except Exception:
        path.unlink(missing_ok=True)
        raise HTTPException(400, "הקובץ הזה הוא לא קובץ MIDI תקין")

    if assignment.reference_midi_path:
        Path(assignment.reference_midi_path).unlink(missing_ok=True)
    assignment.reference_midi_path = str(path)
    session.add(assignment)
    session.commit()
    session.refresh(assignment)
    return assignment


def _assignment(session: Session, assignment_id: int) -> Assignment:
    assignment = session.get(Assignment, assignment_id)
    if not assignment:
        raise HTTPException(404, "היצירה לא נמצאה")
    return assignment


@router.patch("/{assignment_id}", response_model=Assignment)
def update_assignment(assignment_id: int, data: AssignmentUpdate, _: User = Depends(require_teacher),
                      session: Session = Depends(get_session)):
    """Change a piece's name, instructions, book or pages. An empty string clears a field."""
    assignment = _assignment(session, assignment_id)
    for key, value in data.model_dump(exclude_unset=True).items():
        value = value.strip() if isinstance(value, str) else value
        if key == "piece_title" and not value:
            raise HTTPException(400, "ליצירה צריך להיות שם")
        setattr(assignment, key, value or None)
    session.add(assignment)
    session.commit()
    session.refresh(assignment)
    return assignment


# The file's first bytes say what it really is; the browser's content type is only a claim.
IMAGE_KINDS = {b"\xff\xd8\xff": ".jpg", b"\x89PNG\r\n\x1a\n": ".png"}
MAX_IMAGE_BYTES = 12 * 1024 * 1024


def _image_suffix(data: bytes) -> str | None:
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    return next((ext for magic, ext in IMAGE_KINDS.items() if data.startswith(magic)), None)


@router.post("/{assignment_id}/score-image", response_model=Assignment)
async def upload_score_image(assignment_id: int, image: UploadFile = File(...), _: User = Depends(require_teacher),
                             session: Session = Depends(get_session)):
    """A photo of the page in the book, so the student opens the right page at home."""
    assignment = _assignment(session, assignment_id)
    data = await image.read()
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(400, "התמונה גדולה מדי (עד 12MB)")
    suffix = _image_suffix(data)
    if not suffix:
        raise HTTPException(400, "אפשר לצרף רק תמונה (JPG, PNG או WebP)")
    path = storage.UPLOAD_DIR / f"page-{uuid.uuid4().hex}{suffix}"
    path.write_bytes(data)
    if assignment.score_image_path:
        Path(assignment.score_image_path).unlink(missing_ok=True)
    assignment.score_image_path = str(path)
    session.add(assignment)
    session.commit()
    session.refresh(assignment)
    return assignment


@router.delete("/{assignment_id}/score-image", response_model=Assignment)
def delete_score_image(assignment_id: int, _: User = Depends(require_teacher), session: Session = Depends(get_session)):
    assignment = _assignment(session, assignment_id)
    if assignment.score_image_path:
        Path(assignment.score_image_path).unlink(missing_ok=True)
    assignment.score_image_path = None
    session.add(assignment)
    session.commit()
    session.refresh(assignment)
    return assignment


@router.get("/{assignment_id}/score-image")
def score_image(assignment_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)):
    """The student, their family and the teacher can open the page photo; nobody else."""
    assignment = _assignment(session, assignment_id)
    ensure_can_view(session, user, assignment.student_id)
    if not assignment.score_image_path or not Path(assignment.score_image_path).exists():
        raise HTTPException(404, "אין צילום תווים ליצירה הזאת")
    return FileResponse(assignment.score_image_path, headers={"Cache-Control": "private, max-age=3600"})


@router.get("/{assignment_id}/notes")
def score_notes(assignment_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)):
    """The reference score as bars of notes for each hand, for the student's step-by-step guide.

    Notes from middle C up are the right hand, lower ones the left; lengths are in beats.
    """
    from app.analysis.score import load_score

    assignment = _assignment(session, assignment_id)
    ensure_can_view(session, user, assignment.student_id)
    if not assignment.reference_midi_path or not Path(assignment.reference_midi_path).exists():
        raise HTTPException(404, "אין תווים ליצירה הזאת")
    score = load_score(Path(assignment.reference_midi_path))
    beat = 60 / score.tempo_bpm
    bars = []
    for number in range(1, score.bar_count + 1):
        in_bar = sorted((n for n in score.notes if n.bar == number), key=lambda n: n.start)
        hand = lambda right: [  # noqa: E731
            {"pitch": n.pitch, "beats": max(0.25, round((n.end - n.start) / beat * 4) / 4)}
            for n in in_bar if (n.pitch >= 60) == right
        ]
        bars.append({"bar": number, "right": hand(True), "left": hand(False)})
    return {"tempo_bpm": round(score.tempo_bpm), "bars": bars}
