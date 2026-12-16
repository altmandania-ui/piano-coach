"""How practising felt: the child picks a face after practising, the family and the teacher see a month of them."""

from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlmodel import Session, select

from app.auth import current_user, ensure_can_view
from app.db import get_session
from app.models import MOODS, PracticeMood, User
from app.services.week import _local_day

router = APIRouter(prefix="/students", tags=["moods"])


class MoodIn(BaseModel):
    mood: str | None  # None clears the day


class MoodDay(BaseModel):
    day: date
    mood: str


@router.get("/{student_id}/moods", response_model=list[MoodDay])
def list_moods(student_id: int, start: date, end: date, user: User = Depends(current_user),
               session: Session = Depends(get_session)):
    """The faces between two dates, inclusive (a month at most is asked for, but nothing breaks if more)."""
    ensure_can_view(session, user, student_id)
    rows = session.exec(select(PracticeMood).where(PracticeMood.student_id == student_id, PracticeMood.day >= start,
                                                   PracticeMood.day <= end).order_by(PracticeMood.day)).all()
    return [MoodDay(day=r.day, mood=r.mood) for r in rows]


@router.put("/{student_id}/moods/{day}", response_model=MoodDay | None)
def set_mood(student_id: int, day: date, data: MoodIn, user: User = Depends(current_user),
             session: Session = Depends(get_session)):
    """The child (or a parent, with the child) marks a day. Not the teacher: it is the child's feeling, not a grade."""
    ensure_can_view(session, user, student_id)
    if user.role == "teacher":
        raise HTTPException(403, "את התחושה מסמנים הילד/ה או ההורים")
    today = _local_day(datetime.now(timezone.utc))
    if day > today or day < today - timedelta(days=31):
        raise HTTPException(400, "אפשר לסמן רק את היום או ימים מהחודש האחרון")
    if data.mood is not None and data.mood not in MOODS:
        raise HTTPException(400, "אין פרצוף כזה")

    row = session.exec(select(PracticeMood).where(PracticeMood.student_id == student_id, PracticeMood.day == day)).first()
    if data.mood is None:
        if row:
            session.delete(row)
            session.commit()
        return None
    row = row or PracticeMood(student_id=student_id, day=day, mood=data.mood)
    row.mood = data.mood
    row.updated_at = datetime.now(timezone.utc)
    session.add(row)
    session.commit()
    return MoodDay(day=row.day, mood=row.mood)
