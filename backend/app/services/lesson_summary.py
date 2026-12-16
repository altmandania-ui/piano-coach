"""A summary of a recorded lesson, drafted by Gemini for the teacher to edit and approve.

Nothing reaches the family until the teacher approves. Without GEMINI_API_KEY the recording is
still kept and the teacher writes the summary herself.
"""

import json
import time
from pathlib import Path

from pydantic import BaseModel, Field
from sqlmodel import Session, select

from app import config
from app.models import HomeworkTask, Lesson, ProgramItem, Student
from app.services import billing


class HomeworkIdea(BaseModel):
    title: str = Field(description="One concrete practice step, e.g. 'תיבות 5–8 יד שמאל לאט'")
    goal_reps: int = Field(3, ge=1, le=10, description="How many clean repetitions")


class LessonDraft(BaseModel):
    learned: str = Field(description="What was learned in the lesson, 2-4 short sentences for the student and parents")
    needs: list[str] = Field(default_factory=list, description="1-4 specific things the student needs to work on")
    homework: list[HomeworkIdea] = Field(default_factory=list, description="1-3 homework steps")
    private_note: str | None = Field(None, description="Optional note for the teacher only")


class SummaryUnavailable(Exception):
    """There is no Gemini key, so no AI summary."""


INSTRUCTIONS = """אתה עוזר למורה לפסנתר. קיבלת הקלטה של שיעור פרטי שלם: המורה מסבירה והתלמיד/ה מנגנ/ת.
הקשב/י להקלטה וכתוב/כתבי טיוטה בעברית פשוטה וחמה, שהמורה תערוך ותאשר:
- learned: מה למדו בשיעור, 2–4 משפטים קצרים, פונים לתלמיד/ה ולהורים.
- needs: 1–4 דברים מדויקים שהתלמיד/ה צריכ/ה לשפר (לציין תיבות, יד, קצב או טכניקה כשזה נשמע).
- homework: 1–3 צעדי תרגול קונקרטיים לשבוע, כל אחד עם מספר חזרות נקיות (2–5).
- private_note: הערה למורה בלבד, רק אם יש משהו חשוב שלא מתאים להורים.
אל תמציא/י דברים שלא נשמעו. אם חלק לא ברור, כתוב/כתבי את זה בזהירות."""


def lesson_context(session: Session, lesson: Lesson) -> str:
    """What the teacher already knows, so the draft uses the same names for pieces and steps."""
    student = session.get(Student, lesson.student_id)
    open_hw = session.exec(select(HomeworkTask).where(HomeworkTask.student_id == lesson.student_id,
                                                      HomeworkTask.completed == False)).all()  # noqa: E712
    program = session.exec(select(ProgramItem).where(ProgramItem.student_id == lesson.student_id,
                                                     ProgramItem.status == "in_progress")).all()
    lines = [f"תלמיד/ה: {student.name}" + (f", רמה: {student.level}" if student and student.level else "")]
    if program:
        lines.append("בעבודה לפי התוכנית: " + ", ".join(p.title for p in program))
    if open_hw:
        lines.append("שיעורי בית פתוחים: " + ", ".join(h.title for h in open_hw))
    return "\n".join(lines)


def gemini_summarize(audio_path: Path, context: str) -> LessonDraft:
    key = config.gemini_api_key()
    if not key:
        raise SummaryUnavailable()
    from google import genai  # imported here so the app runs without the SDK being configured
    from google.genai import types

    client = genai.Client(api_key=key)
    uploaded = client.files.upload(file=audio_path)
    deadline = time.monotonic() + 120
    while getattr(uploaded.state, "name", "ACTIVE") == "PROCESSING" and time.monotonic() < deadline:
        time.sleep(2)
        uploaded = client.files.get(name=uploaded.name)
    try:
        response, last_error = None, None
        for model in config.gemini_models():
            try:
                response = client.models.generate_content(
                    model=model,
                    contents=[uploaded, f"הקשר מהמורה:\n{context}"],
                    config=types.GenerateContentConfig(
                        system_instruction=INSTRUCTIONS,
                        response_mime_type="application/json",
                        response_schema=LessonDraft,
                    ),
                )
                break
            except Exception as exc:  # busy or retired model: try the next one
                last_error = exc
                if not any(code in str(exc) for code in ("503", "429", "500", "404")):
                    raise
        if response is None:
            raise RuntimeError(f"כל המודלים של Gemini עמוסים כרגע. נסו שוב בעוד כמה דקות. ({last_error})")
    finally:
        try:
            client.files.delete(name=uploaded.name)  # don't leave lesson audio on the provider's side
        except Exception:
            pass
    if isinstance(response.parsed, LessonDraft):
        return response.parsed
    return LessonDraft.model_validate_json(response.text)


# Swapped out in tests.
summarize = gemini_summarize


def draft_summary(session: Session, lesson: Lesson) -> None:
    """Try to draft a summary for the lesson's recording; record the outcome on the lesson."""
    try:
        draft = summarize(Path(lesson.recording_path), lesson_context(session, lesson))
        lesson.summary_draft_json = draft.model_dump_json()
        lesson.summary_status, lesson.summary_error = "draft", None
    except SummaryUnavailable:
        lesson.summary_status, lesson.summary_error = "no_key", None
    except Exception as exc:  # keep the recording even when the AI call fails
        lesson.summary_status, lesson.summary_error = "failed", str(exc)[:300]
    session.add(lesson)
    session.commit()


def approve(session: Session, lesson: Lesson, draft: LessonDraft) -> None:
    """The teacher's edited summary goes into the lesson log, and its homework into the homework list."""
    lesson.learned = draft.learned.strip() or None
    if draft.private_note is not None:
        lesson.private_note = draft.private_note.strip() or None
    lesson.needs_json = json.dumps([n.strip() for n in draft.needs if n.strip()], ensure_ascii=False)
    lesson.summary_status = "approved"
    if lesson.status == "scheduled":
        lesson.status = "done"
        billing.sync_charge(session, lesson)  # a held lesson is charged
    for idea in draft.homework:
        if idea.title.strip():
            session.add(HomeworkTask(student_id=lesson.student_id, lesson_id=lesson.id, title=idea.title.strip(),
                                     goal_reps=idea.goal_reps))
    session.add(lesson)
    session.commit()
