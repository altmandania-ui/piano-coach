"""After a recording: a short summary for the student, a report for the parent and one for the teacher.

All three are written from the analysis alone (no AI), so they are instant and always say
the same thing for the same recording.
"""

import json
from datetime import datetime
from zoneinfo import ZoneInfo

from pydantic import BaseModel
from sqlmodel import Session, select

from app.analysis.analyzer import _bar_ranges
from app.models import Assignment, Lesson, PracticeSession, Student, User

ISRAEL = ZoneInfo("Asia/Jerusalem")


class Report(BaseModel):
    session_id: int
    status: str
    student_name: str
    teacher_name: str
    piece_title: str
    bars_label: str | None  # "תיבות 1 עד 4"
    created_at: datetime
    duration_seconds: float | None
    avg_bpm: float | None
    target_bpm: float | None
    bar_count: int | None
    bars_played: int | None
    bar_bpm: list[float]
    slow_bars: list[int]  # bars clearly slower than the rest: drawn in yellow
    accuracy_percent: float | None
    partial: bool
    # what each reader sees
    student_headline: str
    student_line: str
    next_time: str
    parent_succeeded: str
    parent_help: str
    teacher_next_lesson: str
    next_lesson_at: datetime | None


def _first(name: str) -> str:
    return name.split()[0] if name else ""


def build_report(session: Session, practice: PracticeSession, now: datetime) -> Report:
    a = json.loads(practice.analysis_json or "{}")
    student = session.get(Student, practice.student_id)
    assignment = session.get(Assignment, practice.assignment_id) if practice.assignment_id else None
    teacher = session.exec(select(User).where(User.role == "teacher")).first()
    name = student.name if student else ""
    first = _first(name)

    bar_count = a.get("bar_count")
    partial = bool(a.get("partial"))
    bars_played = bar_count if bar_count and not partial else None
    bar_bpm = a.get("bar_bpm") or []
    typical = sorted(bar_bpm)[len(bar_bpm) // 2] if bar_bpm else None
    slow = [i + 1 for i, b in enumerate(bar_bpm) if typical and b < typical * 0.8]
    mistakes = a.get("mistakes") or []
    note_bars = sorted({m["bar"] for m in mistakes if m.get("bar") and m["kind"] in ("missed_or_wrong_note", "bar_mismatch")})
    stop_bars = sorted({m["bar"] for m in mistakes if m.get("bar") and m["kind"] == "hesitation"} | set(slow))
    accuracy = a.get("accuracy_percent")
    suggestions = a.get("practice_suggestions") or []

    # The student: celebrate first, then one thing to try.
    if partial:
        line = "הקלטת חלק מהקטע. בפעם הבאה נסו לנגן עד הסוף."
    elif bar_count:
        line = f"ניגנת את כל {bar_count} התיבות" + (" ברצף." if not stop_bars else ".")
    else:
        line = f"ניגנת {round(practice.duration_seconds or a.get('duration_seconds') or 0)} שניות."
    if stop_bars:
        b = stop_bars[0]
        next_time = f"ב{_bar_ranges([b])} האטת קצת. נסו לספור עד ארבע בקצב קבוע תוך כדי נגינה."
    elif note_bars:
        next_time = f"נגנו לאט את {_bar_ranges(note_bars[:3])}, כל יד בנפרד, ואחר כך יחד."
    elif not assignment:
        next_time = "בפעם הבאה בחרו קטע מהתרגילים, ופיפו יבדוק גם את התווים ואת הקצב בכל תיבה."
    elif not bar_count:
        next_time = "המורה עוד לא צירפה את התווים של הקטע, אז הפעם בדקנו רק את הקצב. המשיכו לתרגל!"
    else:
        next_time = suggestions[0] if suggestions else "המשיכו כך, ונסו לנגן עם יותר הבעה."

    # The parent: what went well, and one concrete thing to do together at home.
    good = []
    if bars_played:
        good.append(f"{first} ניגן/ה את כל הקטע, {bar_count} תיבות")
    elif not bar_count:
        good.append(f"{first} התאמן/ה {round(practice.duration_seconds or a.get('duration_seconds') or 0)} שניות")
    else:
        good.append(f"{first} התחיל/ה לנגן את הקטע")
    if accuracy is not None and accuracy >= 80:
        good.append(f"כ-{round(accuracy)}% מהתווים נשמעו נכון")
    if bars_played and not stop_bars:
        good.append("ובלי עצירות")
    succeeded = ", ".join(good[:-1]) + (", " if len(good) > 1 else "") + good[-1] + "." if len(good) > 1 else good[0] + "."
    if stop_bars:
        help_ = f"ספרו יחד בקול עד ארבע בקצב אחיד. אחר כך בקשו מ{first} לנגן שוב את {_bar_ranges(stop_bars[:3])}."
    elif note_bars:
        help_ = f"בקשו מ{first} לנגן לכם לאט את {_bar_ranges(note_bars[:3])}, ושאלו איזה צליל הכי קשה."
    else:
        help_ = f"בקשו מ{first} לנגן לכם את הקטע כמו בהופעה קטנה, ומחאו כפיים בסוף."

    # The teacher: where the tempo dropped, and what to work on in the lesson.
    parts = []
    if slow and bar_bpm:
        b = slow[0]
        parts.append(f"בתיבה {b} הקצב ירד ל-{round(bar_bpm[b - 1])} פעימות בדקה.")
        if b > 1:
            parts.append(f"כדאי לתרגל את המעבר מתיבה {b - 1} לתיבה {b}.")
    if note_bars:
        parts.append(f"צלילים לא ברורים ב{_bar_ranges(note_bars[:4])}.")
    if a.get("avg_bpm") and a.get("target_bpm") and a["avg_bpm"] < a["target_bpm"] * 0.85:
        parts.append(f"הקצב הכללי {round(a['avg_bpm'])} מתוך {round(a['target_bpm'])}: אפשר להעלות בהדרגה.")
    teacher_line = " ".join(parts) or (a.get("summary") or practice.summary or "ביצוע יציב, אפשר להתקדם לקטע הבא.")

    local_now = now.astimezone(ISRAEL).replace(tzinfo=None)
    nxt = session.exec(select(Lesson).where(Lesson.student_id == practice.student_id, Lesson.status == "scheduled",
                                            Lesson.starts_at > local_now).order_by(Lesson.starts_at)).first()

    return Report(
        session_id=practice.id, status=practice.status, student_name=name,
        teacher_name=_first(teacher.name) if teacher else "המורה",
        piece_title=assignment.piece_title if assignment else "נגינה חופשית",
        bars_label=f"תיבות 1 עד {bar_count}" if bar_count else None,
        created_at=practice.created_at, duration_seconds=practice.duration_seconds or a.get("duration_seconds"),
        avg_bpm=a.get("avg_bpm"), target_bpm=a.get("target_bpm"), bar_count=bar_count, bars_played=bars_played,
        bar_bpm=bar_bpm, slow_bars=slow, accuracy_percent=accuracy, partial=partial,
        student_headline=f"כל הכבוד, {first}!" if first else "כל הכבוד!",
        student_line=line, next_time=next_time, parent_succeeded=succeeded, parent_help=help_,
        teacher_next_lesson=teacher_line, next_lesson_at=nxt.starts_at if nxt else None,
    )
