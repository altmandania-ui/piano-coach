from sqlalchemy import inspect, text
from sqlmodel import create_engine

from app import db


def test_old_database_gets_new_student_columns(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'old.db'}")
    with engine.begin() as conn:  # the student table as it was before onboarding
        conn.execute(text("CREATE TABLE student (id INTEGER PRIMARY KEY, name VARCHAR NOT NULL, "
                          "level VARCHAR, family_code VARCHAR NOT NULL, created_at DATETIME NOT NULL)"))
        conn.execute(text("INSERT INTO student VALUES (1, 'נועה', NULL, 'ABC234', '2026-01-01')"))
    monkeypatch.setattr(db, "engine", engine)

    db.init_db()

    columns = {c["name"] for c in inspect(engine).get_columns("student")}
    assert {"age", "parent_name", "parent_phone", "notes"} <= columns
    with engine.connect() as conn:
        assert conn.execute(text("SELECT name FROM student")).scalar() == "נועה"
        assert conn.execute(text("SELECT lesson_minutes FROM student")).scalar() == 45
