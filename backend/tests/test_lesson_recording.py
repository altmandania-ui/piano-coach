import json
from datetime import datetime, timedelta, timezone

import pytest
from sqlmodel import Session, SQLModel, create_engine
from sqlmodel.pool import StaticPool

from app.models import HomeworkTask, Lesson, PracticeSession, Student
from app.services import lesson_summary
from app.services.lesson_summary import HomeworkIdea, LessonDraft, SummaryUnavailable
from app.services.needs import class_needs, student_needs

from .conftest import register

AUDIO = ("lesson.webm", b"not really audio", "audio/webm")
DRAFT = LessonDraft(learned="עבדנו על תיבות 5–8 ועל דינמיקה.", needs=["יד שמאל בתיבה 7", "קצב יציב"],
                    homework=[HomeworkIdea(title="תיבות 5–8 יד שמאל לאט", goal_reps=4)], private_note="היה עייף")


@pytest.fixture
def lesson(client, teacher):
    student = client.post("/api/students", json={"name": "נועה"}, headers=teacher).json()
    created = client.post(f"/api/students/{student['id']}/lessons", headers=teacher,
                          json={"starts_at": "2026-12-16T16:00:00"}).json()
    return student, created


def test_without_a_key_the_recording_is_kept_and_the_teacher_writes(client, teacher, lesson, monkeypatch):
    def no_key(*_):
        raise SummaryUnavailable()
    monkeypatch.setattr(lesson_summary, "summarize", no_key)
    _, l = lesson
    state = client.post(f"/api/lessons/{l['id']}/recording", files={"audio": AUDIO}, headers=teacher).json()
    assert state["has_recording"] and state["summary_status"] == "no_key" and state["draft"] is None


def test_ai_draft_is_only_a_draft_until_the_teacher_approves(client, teacher, lesson, monkeypatch):
    monkeypatch.setattr(lesson_summary, "summarize", lambda path, context: DRAFT)
    student, l = lesson
    state = client.post(f"/api/lessons/{l['id']}/recording", files={"audio": AUDIO}, headers=teacher).json()
    assert state["summary_status"] == "draft"
    assert state["draft"]["needs"] == ["יד שמאל בתיבה 7", "קצב יציב"]
    lessons = client.get(f"/api/students/{student['id']}/lessons", headers=teacher).json()
    assert lessons[0]["learned"] is None  # nothing saved yet

    edited = {**DRAFT.model_dump(), "learned": "עבדנו על תיבות 5–8."}
    approved = client.post(f"/api/lessons/{l['id']}/summary/approve", json=edited, headers=teacher).json()
    assert approved["summary_status"] == "approved"
    after = client.get(f"/api/students/{student['id']}/lessons", headers=teacher).json()[0]
    assert after["learned"] == "עבדנו על תיבות 5–8." and after["status"] == "done"
    assert [h["title"] for h in after["homework"]] == ["תיבות 5–8 יד שמאל לאט"]
    assert client.post(f"/api/lessons/{l['id']}/summary/approve", json=edited, headers=teacher).status_code == 400

    needs = client.get(f"/api/students/{student['id']}/needs", headers=teacher).json()
    assert "מהשיעור האחרון: יד שמאל בתיבה 7" in [n["text"] for n in needs["needs"]]


def test_a_failed_ai_call_keeps_the_recording_and_can_be_retried(client, teacher, lesson, monkeypatch):
    def boom(*_):
        raise RuntimeError("503 busy")
    monkeypatch.setattr(lesson_summary, "summarize", boom)
    _, l = lesson
    state = client.post(f"/api/lessons/{l['id']}/recording", files={"audio": AUDIO}, headers=teacher).json()
    assert state["summary_status"] == "failed" and "503" in state["error"]
    monkeypatch.setattr(lesson_summary, "summarize", lambda path, context: DRAFT)
    retried = client.post(f"/api/lessons/{l['id']}/summary/retry", headers=teacher).json()
    assert retried["summary_status"] == "draft"


def test_families_never_reach_the_lesson_audio_or_needs(client, teacher, lesson, monkeypatch):
    monkeypatch.setattr(lesson_summary, "summarize", lambda path, context: DRAFT)
    student, l = lesson
    client.post(f"/api/lessons/{l['id']}/recording", files={"audio": AUDIO}, headers=teacher)
    parent, _ = register(client, "parent", "mom@example.com", "אמא", family_code=student["family_code"])
    for path in (f"/api/lessons/{l['id']}/recording", f"/api/lessons/{l['id']}/recording/audio",
                 f"/api/students/{student['id']}/needs", "/api/needs"):
        assert client.get(path, headers=parent).status_code == 403
    assert client.get(f"/api/lessons/{l['id']}/recording/audio", headers=teacher).status_code == 200


NOW = datetime(2026, 12, 16, 12, 0, tzinfo=timezone.utc)


def test_needs_card_ranks_the_class_by_who_needs_attention():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    SQLModel.metadata.create_all(engine)
    s = Session(engine)
    busy, quiet = Student(name="נועה"), Student(name="דן")
    s.add_all([busy, quiet])
    s.commit()
    s.add_all([
        PracticeSession(student_id=busy.id, audio_path="a", status="analyzed", created_at=NOW - timedelta(days=1)),
        PracticeSession(student_id=quiet.id, audio_path="b", status="analyzed", created_at=NOW - timedelta(days=20)),
        HomeworkTask(student_id=quiet.id, title="סולם דו", created_at=NOW - timedelta(days=9)),
        Lesson(student_id=quiet.id, starts_at=datetime(2026, 12, 14, 16), needs_json=json.dumps(["אצבוע"])),
    ])
    s.commit()

    dan = student_needs(s, quiet, NOW)
    assert [n.kind for n in dan.needs][0] == "quiet"  # the most serious first
    assert {n.text for n in dan.needs} >= {"לא הקליט/ה 20 ימים", "לא התחיל/ה: סולם דו", "מהשיעור האחרון: אצבוע"}
    assert student_needs(s, busy, NOW).needs == []
    assert [r.student_name for r in class_needs(s, NOW)] == ["דן", "נועה"]


def test_one_urgent_need_outranks_several_small_ones():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    SQLModel.metadata.create_all(engine)
    s = Session(engine)
    busy, never = Student(name="א"), Student(name="ב")
    s.add_all([busy, never])
    s.commit()
    s.add_all([
        PracticeSession(student_id=busy.id, audio_path="a", status="analyzed", created_at=NOW - timedelta(days=8)),
        HomeworkTask(student_id=busy.id, title="1", created_at=NOW - timedelta(days=9)),
        HomeworkTask(student_id=busy.id, title="2", created_at=NOW - timedelta(days=9)),
    ])
    s.commit()
    assert [r.student_name for r in class_needs(s, NOW)] == ["ב", "א"]  # never recorded comes first
