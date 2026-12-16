"""Messages: one conversation per student, between the teacher and that student's family."""

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlmodel import Session, func, select

from app.auth import current_user, ensure_can_view, visible_student_ids
from app.db import get_session
from app.models import Message, MessageRead, Student, User

router = APIRouter(prefix="/messages", tags=["messages"])


class MessageOut(BaseModel):
    id: int
    body: str
    created_at: datetime
    sender_name: str
    sender_role: str
    mine: bool


class ThreadOut(BaseModel):
    student_id: int
    student_name: str
    last_body: str | None
    last_at: datetime | None
    last_sender_name: str | None
    unread: int


class SendIn(BaseModel):
    body: str = Field(min_length=1, max_length=2000)


def _last_read(session: Session, user: User, student_id: int) -> int:
    row = session.get(MessageRead, (user.id, student_id))
    return row.last_read_id if row else 0


def _unread(session: Session, user: User, student_id: int) -> int:
    return session.exec(select(func.count()).select_from(Message).where(
        Message.student_id == student_id, Message.id > _last_read(session, user, student_id),
        Message.sender_id != user.id)).one()


def _mark_read(session: Session, user: User, student_id: int) -> None:
    last = session.exec(select(func.max(Message.id)).where(Message.student_id == student_id)).one()
    if last is None:
        return
    row = session.get(MessageRead, (user.id, student_id)) or MessageRead(user_id=user.id, student_id=student_id)
    row.last_read_id = max(row.last_read_id, last)
    session.add(row)
    session.commit()


@router.get("/threads", response_model=list[ThreadOut])
def threads(user: User = Depends(current_user), session: Session = Depends(get_session)):
    """Every conversation this person can see, the most recent first. The teacher sees one per student."""
    allowed = visible_student_ids(session, user)
    query = select(Student).order_by(Student.name)
    if allowed is not None:
        query = query.where(Student.id.in_(allowed))
    out = []
    for student in session.exec(query).all():
        last = session.exec(select(Message, User).join(User, User.id == Message.sender_id)
                            .where(Message.student_id == student.id).order_by(Message.id.desc())).first()
        out.append(ThreadOut(
            student_id=student.id, student_name=student.name,
            last_body=last[0].body if last else None, last_at=last[0].created_at if last else None,
            last_sender_name=last[1].name if last else None, unread=_unread(session, user, student.id),
        ))
    # Conversations with messages first, newest on top; then the rest by name.
    return sorted(out, key=lambda t: (t.last_at is None, -(t.last_at.timestamp() if t.last_at else 0)))


@router.get("/unread")
def unread_total(user: User = Depends(current_user), session: Session = Depends(get_session)):
    allowed = visible_student_ids(session, user)
    ids = allowed if allowed is not None else set(session.exec(select(Student.id)).all())
    return {"count": sum(_unread(session, user, sid) for sid in ids)}


@router.get("/students/{student_id}", response_model=list[MessageOut])
def read_thread(student_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)):
    """The conversation, oldest first. Opening it marks it as read."""
    ensure_can_view(session, user, student_id)
    rows = session.exec(select(Message, User).join(User, User.id == Message.sender_id)
                        .where(Message.student_id == student_id).order_by(Message.id)).all()
    _mark_read(session, user, student_id)
    return [MessageOut(id=m.id, body=m.body, created_at=m.created_at, sender_name=u.name, sender_role=u.role,
                       mine=u.id == user.id) for m, u in rows]


@router.post("/students/{student_id}", response_model=MessageOut, status_code=201)
def send(student_id: int, data: SendIn, user: User = Depends(current_user), session: Session = Depends(get_session)):
    ensure_can_view(session, user, student_id)
    body = data.body.strip()
    if not body:
        raise HTTPException(422, "ההודעה ריקה")
    message = Message(student_id=student_id, sender_id=user.id, body=body)
    session.add(message)
    session.commit()
    session.refresh(message)
    _mark_read(session, user, student_id)  # your own message doesn't count as unread
    return MessageOut(id=message.id, body=message.body, created_at=message.created_at, sender_name=user.name,
                      sender_role=user.role, mine=True)
