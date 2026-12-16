"""'Fix this spot': turn the bars a recording got wrong into one focused homework step."""

import json

from sqlmodel import Session

from app.analysis.score import load_score
from app.errors import AppError
from app.models import Assignment, HomeworkTask, PracticeSession

SLOW_TEMPO = 0.6  # practise the spot at 60% of the piece's tempo


def bar_label(a: int, b: int) -> str:
    return f"תיבה {a}" if a == b else f"תיבות {a}–{b}"


def focus_bars(bars: list[int]) -> tuple[int, int]:
    """The longest run of consecutive problem bars (earliest wins a tie), with one bar of lead-in."""
    bars = sorted(bars)
    runs, start = [], bars[0]
    for prev, cur in zip(bars, bars[1:] + [None]):
        if cur != prev + 1:
            runs.append((start, prev))
            start = cur
    lo, hi = max(runs, key=lambda r: (r[1] - r[0], -r[0]))
    return max(1, lo - 1), hi


def drill_from_recording(session: Session, practice: PracticeSession) -> HomeworkTask:
    bars = json.loads(practice.analysis_json or "{}").get("problem_bars") or []
    if not bars:
        raise AppError("בהקלטה הזאת לא נמצאו תיבות בעייתיות")
    lo, hi = focus_bars(bars)

    tempo = None
    assignment = session.get(Assignment, practice.assignment_id) if practice.assignment_id else None
    if assignment and assignment.reference_midi_path:
        try:
            tempo = round(load_score(assignment.reference_midi_path).tempo_bpm * SLOW_TEMPO)
        except Exception:
            tempo = None
    title = f"{bar_label(lo, hi)} לאט" + (f" (מטרונום {tempo})" if tempo else "") + ", עד שזה יוצא נקי"
    if assignment:
        title = f"{assignment.piece_title}: {title}"
    task = HomeworkTask(student_id=practice.student_id, assignment_id=practice.assignment_id,
                        title=title, bar_from=lo, bar_to=hi, tempo_bpm=tempo, goal_reps=3)
    session.add(task)
    session.commit()
    session.refresh(task)
    return task
