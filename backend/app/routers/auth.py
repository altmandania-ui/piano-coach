from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr, Field
from sqlmodel import Session, select

from app.auth import _bearer, current_user, hash_password, issue_token, verify_password
from app.db import get_session
from app.models import AuthToken, ParentLink, Student, User

router = APIRouter(prefix="/auth", tags=["auth"])


class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=200)
    role: Literal["teacher", "student", "parent"]
    family_code: str | None = None


class LoginIn(BaseModel):
    email: str  # not validated here: a wrong address just fails the login
    password: str


class StudentOut(BaseModel):
    id: int
    name: str
    level: str | None
    family_code: str


class MeOut(BaseModel):
    id: int
    name: str
    email: str
    role: str
    students: list[StudentOut]  # the student's own record, or a parent's children


class AuthOut(BaseModel):
    token: str
    user: MeOut


def _me(session: Session, user: User) -> MeOut:
    if user.role == "student" and user.student_id:
        students = [session.get(Student, user.student_id)]
    elif user.role == "parent":
        ids = session.exec(select(ParentLink.student_id).where(ParentLink.parent_user_id == user.id)).all()
        students = [session.get(Student, i) for i in ids]
    else:
        students = []
    return MeOut(id=user.id, name=user.name, email=user.email, role=user.role,
                 students=[StudentOut.model_validate(s, from_attributes=True) for s in students if s])


def _student_by_code(session: Session, code: str | None) -> Student | None:
    if not code:
        return None
    student = session.exec(select(Student).where(Student.family_code == code.strip().upper())).first()
    if not student:
        raise HTTPException(400, "קוד המשפחה לא נמצא. בדקו את הקוד שקיבלתם מהמורה.")
    return student


def _teacher_exists(session: Session) -> bool:
    return session.exec(select(User).where(User.role == "teacher")).first() is not None


@router.get("/status")
def auth_status(session: Session = Depends(get_session)):
    """Tells the sign-up screen whether the teacher account still needs to be created."""
    return {"teacher_exists": _teacher_exists(session)}


@router.post("/register", response_model=AuthOut, status_code=201)
def register(data: RegisterIn, session: Session = Depends(get_session)):
    email = data.email.lower()
    if session.exec(select(User).where(User.email == email)).first():
        raise HTTPException(400, "כבר קיים חשבון עם האימייל הזה. נסו להתחבר.")
    if data.role == "teacher" and _teacher_exists(session):
        raise HTTPException(400, "כבר יש מורה רשומה באפליקציה.")

    user = User(email=email, name=data.name.strip(), role=data.role, password_hash=hash_password(data.password))
    linked = _student_by_code(session, data.family_code)

    if data.role == "student":
        if linked is None:  # a new student joins the teacher's student bank
            linked = Student(name=user.name)
            session.add(linked)
            session.flush()
        elif session.exec(select(User).where(User.student_id == linked.id)).first():
            raise HTTPException(400, "לתלמיד/ה הזה/ו כבר יש חשבון. נסו להתחבר.")
        user.student_id = linked.id
    elif data.role == "parent" and linked is None:
        raise HTTPException(400, "הורים נרשמים עם קוד המשפחה שהמורה נותנת.")

    session.add(user)
    session.flush()
    if data.role == "parent":
        session.add(ParentLink(parent_user_id=user.id, student_id=linked.id))
    session.commit()
    session.refresh(user)
    return AuthOut(token=issue_token(session, user), user=_me(session, user))


@router.post("/login", response_model=AuthOut)
def login(data: LoginIn, session: Session = Depends(get_session)):
    user = session.exec(select(User).where(User.email == data.email.lower())).first()
    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(401, "האימייל או הסיסמה לא נכונים")
    return AuthOut(token=issue_token(session, user), user=_me(session, user))


@router.get("/me", response_model=MeOut)
def me(user: User = Depends(current_user), session: Session = Depends(get_session)):
    return _me(session, user)


class LinkIn(BaseModel):
    family_code: str


@router.post("/link-child", response_model=MeOut)
def link_child(data: LinkIn, user: User = Depends(current_user), session: Session = Depends(get_session)):
    """A parent adds another child with that child's family code."""
    if user.role != "parent":
        raise HTTPException(403, "רק הורים יכולים לקשר ילד/ה")
    student = _student_by_code(session, data.family_code)
    if not session.get(ParentLink, (user.id, student.id)):
        session.add(ParentLink(parent_user_id=user.id, student_id=student.id))
        session.commit()
    return _me(session, user)


@router.post("/logout", status_code=204)
def logout(creds: HTTPAuthorizationCredentials | None = Depends(_bearer), session: Session = Depends(get_session)):
    if creds and (row := session.get(AuthToken, creds.credentials)):
        session.delete(row)
        session.commit()
