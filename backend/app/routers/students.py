from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app.auth import current_user, ensure_can_view, require_teacher, visible_student_ids
from app.db import get_session
from app.services import reports
from app.services.week import Week, week_summary
from app.models import Assignment, AssignmentBase, Student, StudentBase, StudentUpdate, User

router = APIRouter(prefix="/students", tags=["students"])


@router.get("", response_model=list[Student])
def list_students(user: User = Depends(current_user), session: Session = Depends(get_session)):
    allowed = visible_student_ids(session, user)
    query = select(Student).order_by(Student.name)
    if allowed is not None:
        query = query.where(Student.id.in_(allowed))
    return session.exec(query).all()


@router.post("", response_model=Student, status_code=201)
def create_student(data: StudentBase, _: User = Depends(require_teacher), session: Session = Depends(get_session)):
    fields = {k: _clean(v) for k, v in data.model_dump().items()}
    if not fields["name"]:
        raise HTTPException(422, "חסר שם לתלמיד/ה")
    student = Student.model_validate(fields)
    session.add(student)
    session.commit()
    session.refresh(student)
    return student


@router.get("/{student_id}", response_model=Student)
def get_student(student_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)):
    ensure_can_view(session, user, student_id)
    student = session.get(Student, student_id)
    if not student:
        raise HTTPException(404, "התלמיד/ה לא נמצא/ה")
    return student


def _clean(value):
    return (value.strip() or None) if isinstance(value, str) else value


@router.patch("/{student_id}", response_model=Student)
def update_student(student_id: int, data: StudentUpdate, _: User = Depends(require_teacher),
                   session: Session = Depends(get_session)):
    """The teacher edits a student's onboarding details."""
    student = session.get(Student, student_id)
    if not student:
        raise HTTPException(404, "התלמיד/ה לא נמצא/ה")
    for key, value in data.model_dump(exclude_unset=True).items():
        value = _clean(value)
        if key == "name" and not value:
            continue  # a student always keeps a name
        setattr(student, key, value)
    session.add(student)
    session.commit()
    session.refresh(student)
    return student


@router.get("/{student_id}/assignments", response_model=list[Assignment])
def list_assignments(student_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)):
    ensure_can_view(session, user, student_id)
    return session.exec(select(Assignment).where(Assignment.student_id == student_id)).all()


@router.post("/assignments", response_model=Assignment, status_code=201)
def create_assignment(data: AssignmentBase, _: User = Depends(require_teacher), session: Session = Depends(get_session)):
    if not session.get(Student, data.student_id):
        raise HTTPException(404, "התלמיד/ה לא נמצא/ה")
    assignment = Assignment.model_validate(data)
    session.add(assignment)
    session.commit()
    session.refresh(assignment)
    return assignment


@router.get("/{student_id}/report")
def student_report(student_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)):
    """A summary across all of a student's recordings (teacher, the student, or their parent)."""
    ensure_can_view(session, user, student_id)
    student = session.get(Student, student_id)
    if not student:
        raise HTTPException(404, "התלמיד/ה לא נמצא/ה")
    return reports.student_report(session, student)


@router.get("/{student_id}/week", response_model=Week)
def week(student_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)):
    """This week at a glance, for the student, their family and the teacher."""
    ensure_can_view(session, user, student_id)
    student = session.get(Student, student_id)
    if not student:
        raise HTTPException(404, "התלמיד/ה לא נמצא/ה")
    return week_summary(session, student, datetime.now(timezone.utc))
