import uuid
from pathlib import Path

import mido
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlmodel import Session

from app.db import get_session
from app.models import Assignment
from app import storage

router = APIRouter(prefix="/assignments", tags=["assignments"])


@router.post("/{assignment_id}/reference", response_model=Assignment)
async def upload_reference_score(
    assignment_id: int,
    midi: UploadFile = File(...),
    session: Session = Depends(get_session),
):
    """The teacher attaches the piece's score as a MIDI file; recordings are compared against it."""
    assignment = session.get(Assignment, assignment_id)
    if not assignment:
        raise HTTPException(404, "Assignment not found")

    path = storage.UPLOAD_DIR / f"score-{uuid.uuid4().hex}.mid"
    path.write_bytes(await midi.read())
    try:
        mido.MidiFile(str(path))
    except Exception:
        path.unlink(missing_ok=True)
        raise HTTPException(400, "This file isn't a valid MIDI file")

    if assignment.reference_midi_path:
        Path(assignment.reference_midi_path).unlink(missing_ok=True)
    assignment.reference_midi_path = str(path)
    session.add(assignment)
    session.commit()
    session.refresh(assignment)
    return assignment
