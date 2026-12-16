"""Cancelling lessons, family balances and payments (tracking only)."""

from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from app.auth import current_user, ensure_can_view, require_teacher
from app.db import get_session
from app.models import Charge, Lesson, Payment, Student, User
from app.services import billing

router = APIRouter(tags=["billing"])


# ---------- cancelling a lesson ----------

class CancelOut(BaseModel):
    lesson_id: int
    status: str
    charged: int | None  # ₪ the family owes for it, or None when the cancellation is free


@router.post("/lessons/{lesson_id}/cancel", response_model=CancelOut)
def cancel(lesson_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)):
    """The teacher, the student or a parent cancels an upcoming lesson."""
    lesson = session.get(Lesson, lesson_id)
    if not lesson:
        raise HTTPException(404, "השיעור לא נמצא")
    ensure_can_view(session, user, lesson.student_id)
    billing.cancel_lesson(session, lesson, user)
    session.commit()
    charge = session.exec(select(Charge).where(Charge.lesson_id == lesson.id)).first()
    return CancelOut(lesson_id=lesson.id, status=lesson.status, charged=charge.amount if charge else None)


# ---------- settings ----------

class BillingSettings(BaseModel):
    default_lesson_price: int = Field(ge=0, le=5000)


@router.get("/billing/settings", response_model=BillingSettings)
def get_settings(_: User = Depends(require_teacher), session: Session = Depends(get_session)):
    return BillingSettings(default_lesson_price=billing.studio_settings(session).default_lesson_price)


@router.put("/billing/settings", response_model=BillingSettings)
def set_settings(data: BillingSettings, _: User = Depends(require_teacher), session: Session = Depends(get_session)):
    settings = billing.studio_settings(session)
    settings.default_lesson_price = data.default_lesson_price
    session.add(settings)
    session.commit()
    return data


# ---------- families and their ledgers ----------

class FamilyStudent(BaseModel):
    id: int
    name: str
    lesson_price: int


class FamilyOut(BaseModel):
    key: int  # the first student's id: use it to open the family's ledger
    students: list[FamilyStudent]
    parent_names: list[str]
    charged: int
    paid: int
    balance: int  # positive: the family owes the teacher; negative: paid ahead


class EntryOut(BaseModel):
    kind: str
    on: date
    student_id: int
    student_name: str
    description: str
    amount: int
    payment_id: int | None


class LedgerOut(BaseModel):
    family: FamilyOut
    entries: list[EntryOut]


def _family_out(session: Session, family: billing.Family) -> FamilyOut:
    ids = family.student_ids
    charged = sum(session.exec(select(Charge.amount).where(Charge.student_id.in_(ids))).all())
    paid = sum(session.exec(select(Payment.amount).where(Payment.student_id.in_(ids))).all())
    return FamilyOut(
        key=ids[0], parent_names=family.parent_names, charged=charged, paid=paid, balance=charged - paid,
        students=[FamilyStudent(id=s.id, name=s.name, lesson_price=billing.lesson_price(session, s))
                  for s in family.students],
    )


@router.get("/billing/families", response_model=list[FamilyOut])
def list_families(_: User = Depends(require_teacher), session: Session = Depends(get_session)):
    return [_family_out(session, f) for f in billing.families(session)]


@router.get("/billing/students/{student_id}/ledger", response_model=LedgerOut)
def get_ledger(student_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)):
    """The whole family's charges and payments: for the teacher and that family's parents."""
    if user.role == "student":
        raise HTTPException(403, "התשלומים מוצגים להורים ולמורה")
    ensure_can_view(session, user, student_id)
    family = billing.family_of(session, student_id)
    if not family:
        raise HTTPException(404, "התלמיד/ה לא נמצא/ה")
    return LedgerOut(family=_family_out(session, family),
                     entries=[EntryOut(**vars(e)) for e in billing.ledger(session, family)])


# ---------- payments ----------

class PaymentIn(BaseModel):
    student_id: int
    amount: int = Field(gt=0, le=100_000)
    paid_on: date
    method: Literal["cash", "bit", "transfer", "other"] = "cash"
    note: str | None = Field(None, max_length=200)


@router.post("/billing/payments", response_model=Payment, status_code=201)
def add_payment(data: PaymentIn, _: User = Depends(require_teacher), session: Session = Depends(get_session)):
    if not session.get(Student, data.student_id):
        raise HTTPException(404, "התלמיד/ה לא נמצא/ה")
    payment = Payment(**data.model_dump(), )
    payment.note = (payment.note or "").strip() or None
    session.add(payment)
    session.commit()
    session.refresh(payment)
    return payment


@router.delete("/billing/payments/{payment_id}", status_code=204)
def delete_payment(payment_id: int, _: User = Depends(require_teacher), session: Session = Depends(get_session)):
    payment = session.get(Payment, payment_id)
    if not payment:
        raise HTTPException(404, "התשלום לא נמצא")
    session.delete(payment)
    session.commit()
