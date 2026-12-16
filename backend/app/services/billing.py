"""Lesson charges, cancellations and family balances. Tracking only: no money moves through the app.

The rules:
- A lesson that took place is charged.
- A family that cancels on the lesson's own day (Israel time) is charged; cancelling on any earlier day is free.
- A lesson the teacher cancels is never charged.
- A family is every student who shares a parent account, so siblings have one balance.
"""

from dataclasses import dataclass
from datetime import date, datetime
from zoneinfo import ZoneInfo

from sqlmodel import Session, select

from app.errors import AppError
from app.models import Charge, Lesson, ParentLink, Payment, Student, StudioSettings, User

ISRAEL = ZoneInfo("Asia/Jerusalem")
CHARGED_STATUSES = {"done", "cancelled_late"}


def now_in_israel() -> datetime:
    """Local Israel time without a timezone, the way lessons are stored. Tests replace this."""
    return datetime.now(ISRAEL).replace(tzinfo=None)


def studio_settings(session: Session) -> StudioSettings:
    settings = session.get(StudioSettings, 1)
    if not settings:
        settings = StudioSettings(id=1)
        session.add(settings)
        session.flush()
    return settings


def lesson_price(session: Session, student: Student) -> int:
    if student.lesson_price is not None:
        return student.lesson_price
    return studio_settings(session).default_lesson_price


def sync_charge(session: Session, lesson: Lesson) -> None:
    """Make the lesson's charge match its status. Call after any status change, before committing."""
    charge = session.exec(select(Charge).where(Charge.lesson_id == lesson.id)).first()
    if lesson.status in CHARGED_STATUSES:
        if not charge:  # keep an existing charge's amount: the price at the time it was charged
            student = session.get(Student, lesson.student_id)
            session.add(Charge(lesson_id=lesson.id, student_id=lesson.student_id, amount=lesson_price(session, student)))
    elif charge:
        session.delete(charge)


def remove_charge(session: Session, lesson_id: int) -> None:
    if charge := session.exec(select(Charge).where(Charge.lesson_id == lesson_id)).first():
        session.delete(charge)


def cancel_lesson(session: Session, lesson: Lesson, user: User, now: datetime | None = None) -> None:
    """Cancel an upcoming lesson. The teacher's cancellations are free; a family's is charged on the day itself."""
    now = now or now_in_israel()
    if lesson.status != "scheduled":
        raise AppError("אפשר לבטל רק שיעור שעוד מתוכנן", 400)
    if lesson.starts_at <= now:
        raise AppError("השיעור כבר התחיל, אי אפשר לבטל אותו באפליקציה. דברו עם המורה.", 400)
    if user.role == "teacher":
        lesson.status = "cancelled_by_teacher"
    elif lesson.starts_at.date() == now.date():
        lesson.status = "cancelled_late"
    else:
        lesson.status = "cancelled_early"
    session.add(lesson)
    session.flush()
    sync_charge(session, lesson)


# ---------- families and balances ----------


@dataclass
class Family:
    student_ids: list[int]
    students: list[Student]
    parent_names: list[str]


def families(session: Session) -> list[Family]:
    """Group students who share a parent account. A student without one is a family of their own."""
    students = {s.id: s for s in session.exec(select(Student).order_by(Student.name)).all()}
    links = session.exec(select(ParentLink)).all()
    parent_of: dict[int, list[int]] = {}
    for link in links:
        parent_of.setdefault(link.parent_user_id, []).append(link.student_id)

    group = {sid: sid for sid in students}  # union-find over shared parents

    def find(x: int) -> int:
        while group[x] != x:
            group[x] = group[group[x]]
            x = group[x]
        return x

    for kids in parent_of.values():
        for kid in kids[1:]:
            group[find(kid)] = find(kids[0])

    by_root: dict[int, list[int]] = {}
    for sid in students:
        by_root.setdefault(find(sid), []).append(sid)

    parent_users = {u.id: u for u in session.exec(select(User).where(User.role == "parent")).all()}
    result = []
    for ids in by_root.values():
        names = sorted({parent_users[p].name for p, kids in parent_of.items() if p in parent_users and set(kids) & set(ids)})
        if not names:  # nobody signed up yet: use the parent's name from onboarding
            names = sorted({students[i].parent_name for i in ids if students[i].parent_name})
        result.append(Family(student_ids=sorted(ids), students=[students[i] for i in sorted(ids)], parent_names=names))
    return sorted(result, key=lambda f: f.students[0].name)


def family_of(session: Session, student_id: int) -> Family | None:
    return next((f for f in families(session) if student_id in f.student_ids), None)


@dataclass
class LedgerEntry:
    kind: str  # charge | payment
    on: date
    student_id: int
    student_name: str
    description: str
    amount: int  # positive: owed; negative: paid
    payment_id: int | None = None


METHOD_LABEL = {"cash": "מזומן", "bit": "ביט", "transfer": "העברה בנקאית", "other": "אחר"}


def ledger(session: Session, family: Family) -> list[LedgerEntry]:
    names = {s.id: s.name for s in family.students}
    entries = []
    charges = session.exec(select(Charge, Lesson).join(Lesson, Lesson.id == Charge.lesson_id)
                           .where(Charge.student_id.in_(family.student_ids))).all()
    for charge, lesson in charges:
        description = "שיעור" if lesson.status == "done" else "ביטול ביום השיעור"
        entries.append(LedgerEntry("charge", lesson.starts_at.date(), charge.student_id, names[charge.student_id],
                                   description, charge.amount))
    for payment in session.exec(select(Payment).where(Payment.student_id.in_(family.student_ids))).all():
        description = f"תשלום ({METHOD_LABEL.get(payment.method, payment.method)})"
        if payment.note:
            description += f": {payment.note}"
        entries.append(LedgerEntry("payment", payment.paid_on, payment.student_id, names[payment.student_id],
                                   description, -payment.amount, payment.id))
    return sorted(entries, key=lambda e: (e.on, e.kind), reverse=True)
