"""Availability, the teacher's hours, the weekly timetable and the lessons it creates for the year."""

from datetime import date, datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator
from sqlmodel import Session, delete, select

from app.auth import current_user, ensure_can_view, require_teacher, visible_student_ids
from app.db import get_session
from app.models import AvailabilityWindow, Holiday, TeacherHours, User
from app.services import timetable
from app.services.timetable import Proposal, SlotIn, SlotOut

router = APIRouter(tags=["schedule"])


class WindowIn(BaseModel):
    weekday: int = Field(ge=0, le=6)
    start_min: int = Field(ge=0, le=24 * 60)
    end_min: int = Field(ge=0, le=24 * 60)

    @model_validator(mode="after")
    def check_order(self):
        if self.end_min <= self.start_min:
            raise ValueError("שעת הסיום חייבת להיות אחרי שעת ההתחלה")
        return self


def _windows(rows) -> list[WindowIn]:
    return [WindowIn(weekday=r.weekday, start_min=r.start_min, end_min=r.end_min)
            for r in sorted(rows, key=lambda r: (r.weekday, r.start_min))]


# ---------- availability ----------

@router.get("/students/{student_id}/availability", response_model=list[WindowIn])
def get_availability(student_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)):
    ensure_can_view(session, user, student_id)
    return _windows(session.exec(select(AvailabilityWindow).where(AvailabilityWindow.student_id == student_id)).all())


@router.put("/students/{student_id}/availability", response_model=list[WindowIn])
def set_availability(student_id: int, windows: list[WindowIn], user: User = Depends(current_user),
                     session: Session = Depends(get_session)):
    """Replace the student's weekly availability (the student, a parent or the teacher)."""
    ensure_can_view(session, user, student_id)
    session.exec(delete(AvailabilityWindow).where(AvailabilityWindow.student_id == student_id))
    for w in windows:
        session.add(AvailabilityWindow(student_id=student_id, **w.model_dump()))
    session.commit()
    return get_availability(student_id, user, session)


# ---------- teacher settings ----------

@router.get("/schedule/hours", response_model=list[WindowIn])
def get_hours(_: User = Depends(current_user), session: Session = Depends(get_session)):
    return _windows(session.exec(select(TeacherHours)).all())


@router.put("/schedule/hours", response_model=list[WindowIn])
def set_hours(windows: list[WindowIn], _: User = Depends(require_teacher), session: Session = Depends(get_session)):
    session.exec(delete(TeacherHours))
    for w in windows:
        session.add(TeacherHours(**w.model_dump()))
    session.commit()
    return _windows(session.exec(select(TeacherHours)).all())


class SettingsIO(BaseModel):
    year_start: date | None = None
    year_end: date | None = None
    buffer_minutes: int = Field(0, ge=0, le=60)


@router.get("/schedule/settings", response_model=SettingsIO)
def get_settings(_: User = Depends(require_teacher), session: Session = Depends(get_session)):
    return SettingsIO.model_validate(timetable.settings(session), from_attributes=True)


@router.put("/schedule/settings", response_model=SettingsIO)
def set_settings(data: SettingsIO, _: User = Depends(require_teacher), session: Session = Depends(get_session)):
    if data.year_start and data.year_end and data.year_end <= data.year_start:
        raise HTTPException(400, "סוף השנה חייב להיות אחרי תחילתה")
    row = timetable.settings(session)
    for k, v in data.model_dump().items():
        setattr(row, k, v)
    session.add(row)
    session.commit()
    return data


class HolidayIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    start_date: date
    end_date: date


@router.get("/schedule/holidays", response_model=list[Holiday])
def list_holidays(_: User = Depends(current_user), session: Session = Depends(get_session)):
    return session.exec(select(Holiday).order_by(Holiday.start_date)).all()


@router.post("/schedule/holidays", response_model=Holiday, status_code=201)
def add_holiday(data: HolidayIn, _: User = Depends(require_teacher), session: Session = Depends(get_session)):
    if data.end_date < data.start_date:
        raise HTTPException(400, "תאריך הסיום לפני תאריך ההתחלה")
    h = Holiday(**data.model_dump())
    session.add(h)
    session.commit()
    session.refresh(h)
    return h


@router.delete("/schedule/holidays/{holiday_id}", status_code=204)
def delete_holiday(holiday_id: int, _: User = Depends(require_teacher), session: Session = Depends(get_session)):
    h = session.get(Holiday, holiday_id)
    if h:
        session.delete(h)
        session.commit()


# ---------- the weekly timetable ----------

@router.post("/schedule/solve", response_model=Proposal)
def propose(_: User = Depends(require_teacher), session: Session = Depends(get_session)):
    """Build a proposed weekly timetable. Nothing is saved until the teacher approves it."""
    return timetable.build_proposal(session)


@router.get("/schedule/weekly", response_model=list[SlotOut])
def weekly(user: User = Depends(current_user), session: Session = Depends(get_session)):
    return timetable.weekly_slots(session, visible_student_ids(session, user))


@router.put("/schedule/weekly", response_model=list[SlotOut])
def approve_weekly(slots: list[SlotIn], user: User = Depends(require_teacher), session: Session = Depends(get_session)):
    timetable.save_weekly(session, slots)
    return timetable.weekly_slots(session, None)


@router.post("/schedule/generate-year")
def generate_year_endpoint(_: User = Depends(require_teacher), session: Session = Depends(get_session)):
    return {"created": timetable.generate_year(session, datetime.now(ZoneInfo("Asia/Jerusalem")).date())}
