import json
from collections import Counter

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app.db import get_session
from app.models import Assignment, AssignmentBase, PracticeSession, Student, StudentBase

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
        raise HTTPException(404, "התלמיד/ה לא נמצא/ה")
    return student


@router.get("/{student_id}/assignments", response_model=list[Assignment])
def list_assignments(student_id: int, session: Session = Depends(get_session)):
    return session.exec(select(Assignment).where(Assignment.student_id == student_id)).all()


@router.post("/assignments", response_model=Assignment, status_code=201)
def create_assignment(data: AssignmentBase, session: Session = Depends(get_session)):
    if not session.get(Student, data.student_id):
        raise HTTPException(404, "התלמיד/ה לא נמצא/ה")
    assignment = Assignment.model_validate(data)
    session.add(assignment)
    session.commit()
    session.refresh(assignment)
    return assignment


@router.get("/{student_id}/report")
def student_report(student_id: int, session: Session = Depends(get_session)):
    """A summary for the teacher across all of a student's recordings."""
    student = session.get(Student, student_id)
    if not student:
        raise HTTPException(404, "התלמיד/ה לא נמצא/ה")
    sessions = session.exec(
        select(PracticeSession)
        .where(PracticeSession.student_id == student_id, PracticeSession.status == "analyzed")
        .order_by(PracticeSession.created_at)
    ).all()
    assignments = {a.id: a for a in session.exec(select(Assignment).where(Assignment.student_id == student_id))}

    pieces = []
    by_assignment: dict[int | None, list[PracticeSession]] = {}
    for s in sessions:
        by_assignment.setdefault(s.assignment_id, []).append(s)
    for assignment_id, items in by_assignment.items():
        bar_counts: Counter[int] = Counter()
        for s in items:
            bar_counts.update(json.loads(s.analysis_json or "{}").get("problem_bars", []))
        latest = json.loads(items[-1].analysis_json or "{}")
        assignment = assignments.get(assignment_id)
        pieces.append({
            "assignment_id": assignment_id,
            "piece_title": assignment.piece_title if assignment else "תרגול חופשי",
            "recordings": len(items),
            "accuracy_trend": [s.accuracy_percent for s in items if s.accuracy_percent is not None],
            "tempo_trend": [s.tempo_percent for s in items if s.tempo_percent is not None],
            # Bars that were a problem in more than one recording: what to work on in the lesson.
            "recurring_problem_bars": sorted(b for b, n in bar_counts.items() if n >= 2),
            "latest_summary": items[-1].summary,
            "latest_suggestions": latest.get("practice_suggestions", []),
        })

    return {
        "student": student,
        "total_recordings": len(sessions),
        "total_practice_minutes": round(sum(s.duration_seconds or 0 for s in sessions) / 60, 1),
        "pieces": pieces,
    }
