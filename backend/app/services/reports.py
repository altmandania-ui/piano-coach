"""A summary across all of a student's analysed recordings."""

import json
from collections import Counter

from sqlmodel import Session, select

from app.models import Assignment, PracticeSession, Student


def student_report(session: Session, student: Student) -> dict:
    sessions = session.exec(
        select(PracticeSession)
        .where(PracticeSession.student_id == student.id, PracticeSession.status == "analyzed")
        .order_by(PracticeSession.created_at)
    ).all()
    assignments = {a.id: a for a in session.exec(select(Assignment).where(Assignment.student_id == student.id))}

    by_assignment: dict[int | None, list[PracticeSession]] = {}
    for s in sessions:
        by_assignment.setdefault(s.assignment_id, []).append(s)

    pieces = []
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
