"""Create demo accounts and data for trying the app locally.

    uv run python -m app.seed

Accounts (password for all: piano1234):
    teacher@example.com  - the teacher
    noa@example.com      - a student
    parent@example.com   - Noa's parent
"""

from sqlmodel import Session, select

from app import storage
from app.auth import hash_password
from app.db import engine, init_db
from datetime import date, datetime, timedelta

from app.models import (Assignment, AvailabilityWindow, Holiday, HomeworkTask, Lesson, ParentLink, ProgramItem,
                        ScheduleSettings, Student, TeacherHours, User)

PASSWORD = "piano1234"


def main() -> None:
    init_db()
    with Session(engine) as s:
        if s.exec(select(User).where(User.email == "teacher@example.com")).first():
            print("Demo data already exists.")
            return
        noa = Student(name="נועה כהן", level="שנה שנייה", age=10, parent_name="רונית כהן",
                      parent_phone="050-1234567", notes="אוהבת לנגן שירים מסרטים. עובדים על קריאת תווים.")
        dan = Student(name="דן לוי", level="מתחיל", age=8, parent_name="יעל לוי", parent_phone="052-7654321")
        s.add_all([noa, dan])
        s.flush()
        teacher = User(email="teacher@example.com", name="מיכל המורה", role="teacher", password_hash=hash_password(PASSWORD))
        student = User(email="noa@example.com", name="נועה כהן", role="student", student_id=noa.id,
                       password_hash=hash_password(PASSWORD))
        parent = User(email="parent@example.com", name="רונית כהן", role="parent", password_hash=hash_password(PASSWORD))
        s.add_all([teacher, student, parent])
        s.flush()
        s.add(ParentLink(parent_user_id=parent.id, student_id=noa.id))

        # A short demo piece with its score, so recordings can be analysed straight away.
        from tests.synth import write_midi  # dev-only helper

        midi = write_midi(storage.UPLOAD_DIR / "demo-piece.mid", bpm=80)
        s.add(Assignment(
            student_id=noa.id, piece_title="יצירת הדגמה (דו מז'ור, 4 תיבות)", reference_midi_path=str(midi),
            notes="יד ימין: דו רה מי פה | סול פה מי רה | מי פה סול לה | סול מי רה דו. יד שמאל: דו, סול, דו, סול-דו. קצב 80.",
        ))
        # Two past lessons with homework steps, and a yearly programme.
        today = datetime.now().replace(hour=16, minute=0, second=0, microsecond=0)
        l1 = Lesson(student_id=noa.id, starts_at=today - timedelta(days=14), status="done",
                    learned="סולם סול מז'ור בשתי ידיים. התחלנו את יצירת ההדגמה, תיבות 1–2.")
        l2 = Lesson(student_id=noa.id, starts_at=today - timedelta(days=7), status="done",
                    learned="תיבות 3–4 ביצירת ההדגמה. עבדנו על יד שמאל רגועה.",
                    private_note="להקשיב שוב לתיבה 3. נראה שהיא ממהרת שם.")
        s.add_all([l1, l2])
        s.flush()
        s.add_all([
            HomeworkTask(student_id=noa.id, lesson_id=l1.id, title="סולם סול מז'ור, שתי ידיים", goal_reps=3, done_reps=3, completed=True),
            HomeworkTask(student_id=noa.id, lesson_id=l2.id, title="תיבות 3–4, יד ימין, לאט", goal_reps=3, done_reps=1),
            HomeworkTask(student_id=noa.id, lesson_id=l2.id, title="היצירה כולה, בקצב 60", goal_reps=2),
        ])
        for i, (title, kind, term, status) in enumerate([
            ("יצירת ההדגמה (דו מז'ור)", "piece", "סמסטר א", "in_progress"),
            ("סולמות עם דיאז אחד", "technique", "סמסטר א", "done"),
            ("קריאת תווים במפתח פה", "theory", "סמסטר א", "in_progress"),
            ("ולס בלה מינור", "piece", "סמסטר ב", "planned"),
            ("קונצרט סוף שנה", "performance", "סמסטר ב", "planned"),
        ]):
            s.add(ProgramItem(student_id=noa.id, title=title, kind=kind, term=term, status=status, position=i))
        # Timetable demo: the teacher works Sun–Thu 14:00–19:00; both students entered availability.
        H = 60
        s.add_all([TeacherHours(weekday=d, start_min=14 * H, end_min=19 * H) for d in range(5)])
        s.add_all([
            AvailabilityWindow(student_id=noa.id, weekday=1, start_min=16 * H, end_min=17 * H),
            AvailabilityWindow(student_id=noa.id, weekday=3, start_min=15 * H, end_min=18 * H),
            AvailabilityWindow(student_id=dan.id, weekday=1, start_min=15 * H, end_min=17 * H),
        ])
        year = today.year if today.month >= 9 else today.year - 1
        s.add(ScheduleSettings(id=1, year_start=date(year, 9, 1), year_end=date(year + 1, 6, 20), buffer_minutes=0))
        s.add(Holiday(name="חופשת חנוכה (לדוגמה)", start_date=date(year, 12, 27), end_date=date(year + 1, 1, 2)))
        s.commit()
        print(f"Demo data created. Password for all accounts: {PASSWORD}")


if __name__ == "__main__":
    main()
