from datetime import datetime

from sqlmodel import Session, select

from app.models import Lesson
from app.seed import PASSWORD, STUDENTS, build_demo
from app.db import get_session
from app.main import app


def login(client, email):
    res = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    assert res.status_code == 200, (email, res.json())
    return {"Authorization": f"Bearer {res.json()['token']}"}


def test_demo_studio_works_through_the_app(client):
    session: Session = next(app.dependency_overrides[get_session]())
    counts = build_demo(session, now=datetime(2026, 12, 16, 12, 0))
    assert counts["students"] == len(STUDENTS) and counts["recordings"] == 15 and counts["upcoming_lessons"] > 100

    teacher = login(client, "teacher@example.com")
    students = {s["name"]: s for s in client.get("/api/students", headers=teacher).json()}
    assert len(students) == len(STUDENTS)
    noa = students["נועה כהן"]
    assert noa["level"] == "שנה שנייה" and noa["parent_phone"]

    # Noa's recordings were really analysed and show her getting better.
    report = client.get(f"/api/students/{noa['id']}/report", headers=teacher).json()
    trend = report["pieces"][0]["accuracy_trend"]
    assert report["total_recordings"] == 4 and trend[-1] > trend[0] and trend[-1] >= 95

    # Past lessons are in the past; the next one is on her weekly slot (Sunday 16:00).
    lessons = client.get(f"/api/students/{noa['id']}/lessons", headers=teacher).json()
    past = [l for l in lessons if l["status"] != "scheduled"]
    upcoming = sorted(l["starts_at"] for l in lessons if l["status"] == "scheduled")
    assert len(past) == 6 and all(l["starts_at"] < "2026-12-16" for l in past)
    first = datetime.fromisoformat(upcoming[0])
    assert first.date() > datetime(2026, 12, 16).date() and first.weekday() == 6 and first.hour == 16

    # The timetable has no clashes, and the new student is waiting to be placed.
    weekly = client.get("/api/schedule/weekly", headers=teacher).json()
    assert "שירה אברהם" not in {s["student_name"] for s in weekly}
    proposal = client.post("/api/schedule/solve", headers=teacher).json()
    assert proposal["unplaced"] == []
    assert "שירה אברהם" in {s["student_name"] for s in proposal["slots"]}
    by_day = sorted((s["weekday"], s["start_min"], s["end_min"]) for s in proposal["slots"])
    assert all(a[0] != b[0] or b[1] >= a[2] for a, b in zip(by_day, by_day[1:]))

    # A parent of two sees both children, and only them.
    yael = login(client, "yael@example.com")
    assert {s["name"] for s in client.get("/api/students", headers=yael).json()} == {"דן לוי", "מאיה לוי"}

    # A student sees their own homework, and never the teacher's private notes.
    maya_id = students["מאיה לוי"]["id"]
    maya = login(client, "maya@example.com")
    assert client.get(f"/api/students/{maya_id}/homework", headers=maya).json()
    maya_lessons = client.get(f"/api/students/{maya_id}/lessons", headers=maya).json()
    assert all(not l.get("private_note") for l in maya_lessons)

    # Every past lesson in the demo sits on a teaching day (Sunday to Thursday).
    assert all(l.starts_at.weekday() in (6, 0, 1, 2, 3) for l in session.exec(select(Lesson)).all())


def test_demo_has_balances_to_show(client):
    session: Session = next(app.dependency_overrides[get_session]())
    build_demo(session, now=datetime(2026, 12, 16, 12, 0), with_recordings=False)
    teacher = login(client, "teacher@example.com")
    families = {tuple(s["name"] for s in f["students"]): f for f in
                client.get("/api/billing/families", headers=teacher).json()}
    assert families[("דן לוי", "מאיה לוי")]["balance"] == 370  # siblings: one family, one balance
    assert families[("איתי מזרחי",)]["balance"] == -200  # paid ahead
    assert families[("תמר ביטון",)]["balance"] == 0
    assert families[("נועה כהן",)]["charged"] > 0
    # The parent sees the same numbers, with payments in the ledger.
    yael = login(client, "yael@example.com")
    entries = client.get(f"/api/billing/students/{families[('דן לוי', 'מאיה לוי')]['key']}/ledger", headers=yael).json()["entries"]
    assert any(e["kind"] == "payment" for e in entries) and any(e["description"] == "שיעור" for e in entries)


def test_demo_has_conversations_and_an_address(client):
    session: Session = next(app.dependency_overrides[get_session]())
    build_demo(session, now=datetime(2026, 12, 16, 12, 0), with_recordings=False)
    teacher = login(client, "teacher@example.com")
    assert client.get("/api/messages/unread", headers=teacher).json()["count"] == 2  # Noa's parent and Itay
    threads = client.get("/api/messages/threads", headers=teacher).json()
    assert {threads[0]["student_name"], threads[1]["student_name"]} == {"נועה כהן", "איתי מזרחי"}
    parent = login(client, "parent@example.com")
    assert client.get("/api/messages/unread", headers=parent).json()["count"] == 0
    assert client.get("/api/studio/location", headers=parent).json()["waze_url"]
