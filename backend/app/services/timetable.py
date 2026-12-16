"""The weekly timetable: proposing it from availability, saving it, and turning it into the year's lessons.

The search itself is in app.scheduling (pure, no database); this module reads and writes the tables.
"""

from datetime import date, datetime, timedelta

from pydantic import BaseModel, Field
from sqlmodel import Session, delete, select

from app.errors import AppError, NotFound
from app.models import AvailabilityWindow, Holiday, Lesson, ScheduleSettings, Student, TeacherHours, WeeklySlot
from app.scheduling import DAY_NAMES, StudentRequest, Window, fmt_time, solve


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


class SlotIn(BaseModel):
    student_id: int
    weekday: int = Field(ge=0, le=6)
    start_min: int = Field(ge=0, le=24 * 60)
    locked: bool = False


def settings(session: Session) -> ScheduleSettings:
    return session.get(ScheduleSettings, 1) or ScheduleSettings(id=1)


def label(weekday: int, start: int, end: int) -> str:
    # The time range is wrapped in a left-to-right isolate, so "16:00–16:45" isn't reversed in Hebrew text.
    return f"יום {DAY_NAMES[weekday]} ⁦{fmt_time(start)}–{fmt_time(end)}⁩"


def slot_out(slot: WeeklySlot, name: str) -> SlotOut:
    end = slot.start_min + slot.duration
    return SlotOut(student_id=slot.student_id, student_name=name, weekday=slot.weekday, start_min=slot.start_min,
                   end_min=end, locked=slot.locked, label=label(slot.weekday, slot.start_min, end))


def weekly_slots(session: Session, allowed: set[int] | None) -> list[SlotOut]:
    """The saved timetable; `allowed` limits it to some students (None = everyone, for the teacher)."""
    query = select(WeeklySlot, Student).join(Student, Student.id == WeeklySlot.student_id)
    if allowed is not None:
        query = query.where(WeeklySlot.student_id.in_(allowed))
    rows = session.exec(query.order_by(WeeklySlot.weekday, WeeklySlot.start_min)).all()
    return [slot_out(slot, student.name) for slot, student in rows]


def build_proposal(session: Session) -> Proposal:
    """Run the solver over everyone's availability. Nothing is saved."""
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
        raise AppError("קודם צריך להגדיר את שעות העבודה של המורה")
    result = solve(requests, hours, buffer=settings(session).buffer_minutes)
    locked = {sid for sid, w in slots.items() if w.locked}
    return Proposal(
        slots=[SlotOut(student_id=p.student_id, student_name=names[p.student_id], weekday=p.weekday,
                       start_min=p.start, end_min=p.end, locked=p.student_id in locked,
                       label=label(p.weekday, p.start, p.end)) for p in result.placements],
        unplaced=[UnplacedOut(student_id=u.student_id, student_name=u.name, reason=u.reason) for u in result.unplaced],
    )


def save_weekly(session: Session, slots: list[SlotIn]) -> None:
    """Replace the weekly timetable, refusing overlaps."""
    students = {s.id: s for s in session.exec(select(Student)).all()}
    spans = []
    for slot in slots:
        if slot.student_id not in students:
            raise NotFound("התלמיד/ה לא נמצא/ה")
        spans.append((slot.weekday, slot.start_min, slot.start_min + students[slot.student_id].lesson_minutes,
                      students[slot.student_id].name))
    spans.sort()
    for a, b in zip(spans, spans[1:]):
        if a[0] == b[0] and b[1] < a[2]:
            raise AppError(f"יש חפיפה בין {a[3]} ל{b[3]} ביום {DAY_NAMES[a[0]]}")
    session.exec(delete(WeeklySlot))
    for slot in slots:
        session.add(WeeklySlot(student_id=slot.student_id, weekday=slot.weekday, start_min=slot.start_min,
                               duration=students[slot.student_id].lesson_minutes, locked=slot.locked))
    session.commit()


def _weekday_il(d: date) -> int:
    return (d.weekday() + 1) % 7  # Python: Monday=0 -> ours: Sunday=0


def generate_year(session: Session, today: date) -> int:
    """Create a "scheduled" lesson for every weekly slot from today to the end of the year.

    Skips holidays, replaces future lessons that are still only scheduled, and never adds a second
    lesson on a day that already has one logged. Returns how many lessons were created.
    """
    year = settings(session)
    if not year.year_start or not year.year_end:
        raise AppError("קודם צריך להגדיר תאריכי התחלה וסיום לשנת הלימודים")
    holidays = session.exec(select(Holiday)).all()
    slots = session.exec(select(WeeklySlot)).all()
    first = max(year.year_start, today)
    first_dt = datetime.combine(first, datetime.min.time())

    session.exec(delete(Lesson).where(Lesson.status == "scheduled", Lesson.starts_at >= first_dt))
    taken = {(l.student_id, l.starts_at.date())
             for l in session.exec(select(Lesson).where(Lesson.starts_at >= first_dt)).all()}
    created = 0
    for slot in slots:
        d = first + timedelta(days=(slot.weekday - _weekday_il(first)) % 7)
        while d <= year.year_end:
            if (slot.student_id, d) not in taken and not any(h.start_date <= d <= h.end_date for h in holidays):
                session.add(Lesson(student_id=slot.student_id, duration_minutes=slot.duration, status="scheduled",
                                   starts_at=datetime.combine(d, datetime.min.time()) + timedelta(minutes=slot.start_min)))
                created += 1
            d += timedelta(days=7)
    session.commit()
    return created
