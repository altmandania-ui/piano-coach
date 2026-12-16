import json
from datetime import datetime, timedelta, timezone

from sqlmodel import Session, SQLModel, create_engine
from sqlmodel.pool import StaticPool

from app.models import Lesson, PracticeSession, Student
from app.services.today import today_view

from .conftest import enrolled_student

# 16 Dec 2026, 08:00 UTC = 10:00 in Israel
NOW = datetime(2026, 12, 16, 8, 0, tzinfo=timezone.utc)


def make_session():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    SQLModel.metadata.create_all(engine)
    return Session(engine)


def test_today_lists_lessons_recent_recordings_and_quiet_students():
    s = make_session()
    noa, dan, maya = Student(name="נועה"), Student(name="דן"), Student(name="מאיה")
    s.add_all([noa, dan, maya])
    s.commit()
    s.add_all([
        Lesson(student_id=noa.id, starts_at=datetime(2026, 12, 16, 16, 0)),           # today
        Lesson(student_id=dan.id, starts_at=datetime(2026, 12, 16, 15, 0)),           # today, earlier
        Lesson(student_id=maya.id, starts_at=datetime(2026, 12, 17, 16, 0)),          # tomorrow
        PracticeSession(student_id=noa.id, audio_path="a", status="analyzed", accuracy_percent=91,
                        analysis_json=json.dumps({"problem_bars": [3, 4]}), created_at=NOW - timedelta(days=1)),
        PracticeSession(student_id=dan.id, audio_path="b", status="analyzed",
                        created_at=NOW - timedelta(days=12)),                         # old: Dan is quiet
    ])
    s.commit()

    t = today_view(s, NOW)

    assert t.date == "2026-12-16"
    assert [l.student_name for l in t.lessons] == ["דן", "נועה"]
    assert [(r.student_name, r.problem_bars) for r in t.recent_recordings] == [("נועה", 2)]
    quiet = {q.student_name: q.days_since for q in t.quiet_students}
    assert quiet == {"דן": 12, "מאיה": None}


def test_only_the_teacher_sees_today(client, teacher):
    student, _ = enrolled_student(client, teacher, "kid@example.com")
    assert client.get("/api/today", headers=student).status_code == 403
    assert client.get("/api/today", headers=teacher).status_code == 200
