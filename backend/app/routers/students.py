import json
from collections import Counter

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app.auth import current_user, ensure_can_view, require_teacher, visible_student_ids
from app.db import get_session
from app.models import Assignment, AssignmentBase, PracticeSession, Student, StudentBase, StudentUpdate, User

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
