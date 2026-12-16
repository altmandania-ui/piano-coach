from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app.db import get_session
from app.models import Assignment, AssignmentBase, Student, StudentBase

router = APIRouter(prefix="/students", tags=["students"])


@router.get("", response_model=list[Student])
def list_students(session: Session = Depends(get_session)):
    return session.exec(select(Student)).all()


@router.post("", response_model=Student, status_code=201)
def create_student(data: StudentBase, session: Session = Depends(get_session)):
    student = Student.model_validate(data)
    session.add(student)
    session.commit()
    session.refresh(student)
    return student


@router.get("/{student_id}", response_model=Student)
def get_student(student_id: int, session: Session = Depends(get_session)):
    student = session.get(Student, student_id)
    if not student:
        raise HTTPException(404, "Student not found")
    return student


@router.get("/{student_id}/assignments", response_model=list[Assignment])
def list_assignments(student_id: int, session: Session = Depends(get_session)):
    return session.exec(select(Assignment).where(Assignment.student_id == student_id)).all()


@router.post("/assignments", response_model=Assignment, status_code=201)
def create_assignment(data: AssignmentBase, session: Session = Depends(get_session)):
    if not session.get(Student, data.student_id):
        raise HTTPException(404, "Student not found")
    assignment = Assignment.model_validate(data)
    session.add(assignment)
    session.commit()
    session.refresh(assignment)
    return assignment
