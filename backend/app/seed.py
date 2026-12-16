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
from app.models import Assignment, ParentLink, Student, User

PASSWORD = "piano1234"


def main() -> None:
    init_db()
    with Session(engine) as s:
        if s.exec(select(User).where(User.email == "teacher@example.com")).first():
            print("Demo data already exists.")
            return
        noa = Student(name="נועה כהן", level="שנה שנייה")
        dan = Student(name="דן לוי", level="מתחיל")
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
        s.commit()
        print(f"Demo data created. Password for all accounts: {PASSWORD}")


if __name__ == "__main__":
    main()
