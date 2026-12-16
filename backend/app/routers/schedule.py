"""Availability, the teacher's hours, the weekly timetable and the lessons it creates for the year."""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator
from sqlmodel import Session, delete, select

from app.auth import current_user, ensure_can_view, require_teacher, visible_student_ids
from app.db import get_session
from app.models import (AvailabilityWindow, Holiday, Lesson, ScheduleSettings, Student, TeacherHours, User,
                        WeeklySlot)
from app.scheduling import DAY_NAMES, StudentRequest, Window, fmt_time, solve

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


def _settings(session: Session) -> ScheduleSettings:
    return session.get(ScheduleSettings, 1) or ScheduleSettings(id=1)


@router.get("/schedule/settings", response_model=SettingsIO)
def get_settings(_: User = Depends(require_teacher), session: Session = Depends(get_session)):
    return SettingsIO.model_validate(_settings(session), from_attributes=True)


@router.put("/schedule/settings", response_model=SettingsIO)
def set_settings(data: SettingsIO, _: User = Depends(require_teacher), session: Session = Depends(get_session)):
    if data.year_start and data.year_end and data.year_end <= data.year_start:
        raise HTTPException(400, "סוף השנה חייב להיות אחרי תחילתה")
    row = _settings(session)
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

class SlotOut(BaseModel):
    student_id: int
    student_name: str
    weekday: int
    start_min: int
    end_min: int
    locked: bool = False
    label: str  # e.g. "יום שני 16:00–16:45"


class UnplacedOut(BaseModel):
    student_id: int
    student_name: str
    reason: str


class Proposal(BaseModel):
    slots: list[SlotOut]
    unplaced: list[UnplacedOut]


def _label(weekday: int, start: int, end: int) -> str:
    # The time range is wrapped in a left-to-right isolate, so "16:00–16:45" isn't reversed in Hebrew text.
    return f"יום {DAY_NAMES[weekday]} \u2066{fmt_time(start)}–{fmt_time(end)}\u2069"


def _slot_out(slot: WeeklySlot, name: str) -> SlotOut:
    end = slot.start_min + slot.duration
    return SlotOut(student_id=slot.student_id, student_name=name, weekday=slot.weekday, start_min=slot.start_min,
                   end_min=end, locked=slot.locked, label=_label(slot.weekday, slot.start_min, end))


def build_proposal(session: Session) -> Proposal:
    students = session.exec(select(Student)).all()
    names = {s.id: s.name for s in students}
    slots = {w.student_id: w for w in session.exec(select(WeeklySlot)).all()}
    requests = []
    for s in students:
        avail = session.exec(select(AvailabilityWindow).where(AvailabilityWindow.student_id == s.id)).all()
        slot = slots.get(s.id)
        requests.append(StudentRequest(
            student_id=s.id, name=s.name, duration=s.lesson_minutes,
            availability=[Window(a.weekday, a.start_min, a.end_min) for a in avail],
            current=(slot.weekday, slot.start_min) if slot else None, locked=bool(slot and slot.locked),
        ))
    hours = [Window(h.weekday, h.start_min, h.end_min) for h in session.exec(select(TeacherHours)).all()]
    if not hours:
        raise HTTPException(400, "קודם צריך להגדיר את שעות העבודה של המורה")
    result = solve(requests, hours, buffer=_settings(session).buffer_minutes)
    locked = {sid for sid, w in slots.items() if w.locked}
    return Proposal(
        slots=[SlotOut(student_id=p.student_id, student_name=names[p.student_id], weekday=p.weekday,
                       start_min=p.start, end_min=p.end, locked=p.student_id in locked,
                       label=_label(p.weekday, p.start, p.end)) for p in result.placements],
        unplaced=[UnplacedOut(student_id=u.student_id, student_name=u.name, reason=u.reason) for u in result.unplaced],
    )


@router.post("/schedule/solve", response_model=Proposal)
def propose(_: User = Depends(require_teacher), session: Session = Depends(get_session)):
    """Build a proposed weekly timetable. Nothing is saved until the teacher approves it."""
    return build_proposal(session)


@router.get("/schedule/weekly", response_model=list[SlotOut])
def weekly(user: User = Depends(current_user), session: Session = Depends(get_session)):
    allowed = visible_student_ids(session, user)
    query = select(WeeklySlot, Student).join(Student, Student.id == WeeklySlot.student_id)
    if allowed is not None:
        query = query.where(WeeklySlot.student_id.in_(allowed))
    rows = session.exec(query.order_by(WeeklySlot.weekday, WeeklySlot.start_min)).all()
    return [_slot_out(slot, student.name) for slot, student in rows]


class SlotIn(BaseModel):
    student_id: int
    weekday: int = Field(ge=0, le=6)
    start_min: int = Field(ge=0, le=24 * 60)
    locked: bool = False


def save_weekly(session: Session, slots: list[SlotIn]) -> None:
    """Replace the weekly timetable, checking for overlaps."""
    students = {s.id: s for s in session.exec(select(Student)).all()}
    spans = []
    for slot in slots:
        if slot.student_id not in students:
            raise HTTPException(404, "התלמיד/ה לא נמצא/ה")
        spans.append((slot.weekday, slot.start_min, slot.start_min + students[slot.student_id].lesson_minutes,
                      students[slot.student_id].name))
    spans.sort()
    for a, b in zip(spans, spans[1:]):
        if a[0] == b[0] and b[1] < a[2]:
            raise HTTPException(400, f"יש חפיפה בין {a[3]} ל{b[3]} ביום {DAY_NAMES[a[0]]}")
    session.exec(delete(WeeklySlot))
    for slot in slots:
        session.add(WeeklySlot(student_id=slot.student_id, weekday=slot.weekday, start_min=slot.start_min,
                               duration=students[slot.student_id].lesson_minutes, locked=slot.locked))
    session.commit()


@router.put("/schedule/weekly", response_model=list[SlotOut])
def approve_weekly(slots: list[SlotIn], user: User = Depends(require_teacher), session: Session = Depends(get_session)):
    save_weekly(session, slots)
    return weekly(user, session)


# ---------- lessons for the whole year ----------

def _weekday_il(d: date) -> int:
    return (d.weekday() + 1) % 7  # Python: Monday=0 -> ours: Sunday=0


def generate_year(session: Session, today: date) -> int:
    settings = _settings(session)
    if not settings.year_start or not settings.year_end:
        raise HTTPException(400, "קודם צריך להגדיר תאריכי התחלה וסיום לשנת הלימודים")
    holidays = session.exec(select(Holiday)).all()
    slots = session.exec(select(WeeklySlot)).all()
    first = max(settings.year_start, today)

    # Replace future lessons that are still just "scheduled"; lessons already logged stay untouched.
    session.exec(delete(Lesson).where(Lesson.status == "scheduled",
                                      Lesson.starts_at >= datetime.combine(first, datetime.min.time())))
    # Days that already have a lesson logged (done, cancelled...) for that student: don't add another.
    taken = {(l.student_id, l.starts_at.date()) for l in session.exec(
        select(Lesson).where(Lesson.starts_at >= datetime.combine(first, datetime.min.time()))).all()}
    created = 0
    for slot in slots:
        d = first + timedelta(days=(slot.weekday - _weekday_il(first)) % 7)
        while d <= settings.year_end:
            if (slot.student_id, d) not in taken and not any(h.start_date <= d <= h.end_date for h in holidays):
                session.add(Lesson(student_id=slot.student_id, duration_minutes=slot.duration, status="scheduled",
                                   starts_at=datetime.combine(d, datetime.min.time()) + timedelta(minutes=slot.start_min)))
                created += 1
            d += timedelta(days=7)
    session.commit()
    return created


@router.post("/schedule/generate-year")
def generate_year_endpoint(_: User = Depends(require_teacher), session: Session = Depends(get_session)):
    return {"created": generate_year(session, datetime.now(ZoneInfo("Asia/Jerusalem")).date())}
