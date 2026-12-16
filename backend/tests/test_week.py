from datetime import datetime, timedelta, timezone

from sqlmodel import Session, SQLModel, create_engine
from sqlmodel.pool import StaticPool

from app.models import Assignment, HomeworkTask, Lesson, PracticeSession, Student
from app.services.week import week_summary

from .conftest import enrolled_student, register

# Wednesday 16 Dec 2026, 12:00 UTC (14:00 in Israel)
NOW = datetime(2026, 12, 16, 12, 0, tzinfo=timezone.utc)


def _db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    SQLModel.metadata.create_all(engine)
    return Session(engine)


def test_week_days_streak_homework_and_lessons():
    s = _db()
    noa = Student(name="נועה")
    s.add(noa)
    s.commit()
    rec = lambda days_ago, **kw: PracticeSession(student_id=noa.id, audio_path="x", status="analyzed",  # noqa: E731
                                                 created_at=NOW - timedelta(days=days_ago), **kw)
    s.add_all([
        rec(0), rec(1), rec(1), rec(2),  # Wed, Tue (twice), Mon: a 3-day streak
        rec(5),  # last Friday: not this week, and breaks nothing since Sunday is missing
        HomeworkTask(student_id=noa.id, title="סולם", goal_reps=4, done_reps=3),
        HomeworkTask(student_id=noa.id, title="מינואט", goal_reps=3, done_reps=5),  # over the goal counts as the goal
        HomeworkTask(student_id=noa.id, title="ישן", goal_reps=3, done_reps=3, completed=True),
        Lesson(student_id=noa.id, starts_at=datetime(2026, 12, 13, 16), learned="מינואט, תיבות 1–8", status="done"),
        Lesson(student_id=noa.id, starts_at=datetime(2026, 12, 20, 16)),
    ])
    s.commit()

    w = week_summary(s, noa, NOW)
    assert [d.date.isoformat() for d in w.days][0] == "2026-12-13"  # starts on Sunday
    assert [d.practised for d in w.days] == [False, True, True, True, False, False, False]
    assert w.days[2].recordings == 2
    assert (w.practice_days, w.streak) == (3, 3)
    assert (w.homework_open, w.homework_reps_done, w.homework_reps_goal) == (2, 6, 7)
    assert w.last_lesson_learned == "מינואט, תיבות 1–8"
    assert w.next_lesson_at == datetime(2026, 12, 20, 16)


def test_streak_survives_until_today_is_played_and_late_evening_counts_as_the_local_day():
    s = _db()
    dan = Student(name="דן")
    s.add(dan)
    s.commit()
    # 22:30 UTC on Monday is already Tuesday 00:30 in Israel
    s.add_all([PracticeSession(student_id=dan.id, audio_path="x", created_at=datetime(2026, 12, 14, 22, 30, tzinfo=timezone.utc)),
               PracticeSession(student_id=dan.id, audio_path="x", created_at=datetime(2026, 12, 13, 9, 0, tzinfo=timezone.utc))])
    s.commit()
    w = week_summary(s, dan, NOW)
    assert [d.practised for d in w.days][:4] == [True, False, True, False]
    assert w.streak == 1  # Tuesday only: nothing yet today, and Monday is empty


def test_before_and_after_needs_two_scored_recordings_of_the_piece():
    s = _db()
    maya = Student(name="מאיה")
    s.add(maya)
    s.commit()
    piece = Assignment(student_id=maya.id, piece_title="מינואט")
    s.add(piece)
    s.commit()
    for days_ago, acc in [(20, 61.0), (9, 70.0), (1, 88.0)]:
        s.add(PracticeSession(student_id=maya.id, assignment_id=piece.id, audio_path="x", accuracy_percent=acc,
                              created_at=NOW - timedelta(days=days_ago)))
    s.commit()
    [p] = week_summary(s, maya, NOW).progress
    assert (p.piece_title, p.first_accuracy, p.latest_accuracy) == ("מינואט", 61.0, 88.0)


def test_families_hear_only_their_own_recordings(client, teacher, tmp_path):
    student_headers, me = enrolled_student(client, teacher, "noa@example.com", "נועה")
    sid = me["students"][0]["id"]
    audio = tmp_path / "take.webm"
    audio.write_bytes(b"audio")
    from app.db import get_session
    from app.main import app
    db = next(app.dependency_overrides[get_session]())
    take = PracticeSession(student_id=sid, audio_path=str(audio))
    db.add(take)
    db.commit()

    assert client.get(f"/api/sessions/{take.id}/audio", headers=student_headers).content == b"audio"
    other = client.post("/api/students", json={"name": "דן"}, headers=teacher).json()
    stranger, _ = register(client, "parent", "p@example.com", "הורה", family_code=other["family_code"])
    assert client.get(f"/api/sessions/{take.id}/audio", headers=stranger).status_code == 404
    assert client.get(f"/api/students/{sid}/week", headers=stranger).status_code == 404
    assert client.get(f"/api/students/{sid}/week", headers=student_headers).json()["practice_days"] >= 1


def test_week_returns_the_practice_goal_the_teacher_set(client, teacher):
    student_headers, me = enrolled_student(client, teacher, "noa@example.com", "נועה")
    sid = me["students"][0]["id"]
    assert client.get(f"/api/students/{sid}/week", headers=student_headers).json()["practice_goal_days"] == 4
    res = client.patch(f"/api/students/{sid}", headers=teacher, json={"practice_goal_days": 6})
    assert res.status_code == 200 and res.json()["practice_goal_days"] == 6
    assert client.get(f"/api/students/{sid}/week", headers=student_headers).json()["practice_goal_days"] == 6
    assert client.patch(f"/api/students/{sid}", headers=teacher, json={"practice_goal_days": 8}).status_code == 422
