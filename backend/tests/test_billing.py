from datetime import datetime

import pytest

from app.services import billing

from .conftest import enrolled_student, register

NOW = datetime(2026, 12, 16, 10, 0)  # a Wednesday morning, Israel time


@pytest.fixture(autouse=True)
def fixed_clock(monkeypatch):
    monkeypatch.setattr(billing, "now_in_israel", lambda: NOW)


def family(client, teacher, price=None):
    """A student with a parent account. Returns (student_id, student headers, parent headers)."""
    body = {"name": "נועה"} | ({"lesson_price": price} if price is not None else {})
    noa = client.post("/api/students", json=body, headers=teacher).json()
    student, _ = register(client, "student", "s@example.com", "נועה", family_code=noa["family_code"])
    parent, _ = register(client, "parent", "p@example.com", "רונית", family_code=noa["family_code"])
    return noa["id"], student, parent


def lesson(client, teacher, sid, when, status="scheduled"):
    return client.post(f"/api/students/{sid}/lessons", headers=teacher,
                       json={"starts_at": when, "status": status}).json()


def ledger(client, headers, sid):
    return client.get(f"/api/billing/students/{sid}/ledger", headers=headers).json()


def test_cancelling_a_day_ahead_is_free(client, teacher):
    sid, _, parent = family(client, teacher)
    tomorrow = lesson(client, teacher, sid, "2026-12-17T16:00:00")
    res = client.post(f"/api/lessons/{tomorrow['id']}/cancel", headers=parent).json()
    assert res == {"lesson_id": tomorrow["id"], "status": "cancelled_early", "charged": None}
    assert ledger(client, parent, sid)["family"]["balance"] == 0


def test_cancelling_on_the_day_is_charged(client, teacher):
    sid, student, parent = family(client, teacher, price=120)
    today = lesson(client, teacher, sid, "2026-12-16T16:00:00")
    res = client.post(f"/api/lessons/{today['id']}/cancel", headers=student).json()
    assert res["status"] == "cancelled_late" and res["charged"] == 120
    book = ledger(client, parent, sid)
    assert book["family"]["balance"] == 120
    assert book["entries"][0]["description"] == "ביטול ביום השיעור"


def test_teacher_cancellation_is_free_even_on_the_day(client, teacher):
    sid, _, parent = family(client, teacher)
    today = lesson(client, teacher, sid, "2026-12-16T16:00:00")
    res = client.post(f"/api/lessons/{today['id']}/cancel", headers=teacher).json()
    assert res["status"] == "cancelled_by_teacher" and res["charged"] is None


def test_cannot_cancel_a_lesson_that_started_or_is_not_planned(client, teacher):
    sid, _, parent = family(client, teacher)
    started = lesson(client, teacher, sid, "2026-12-16T09:30:00")
    assert client.post(f"/api/lessons/{started['id']}/cancel", headers=parent).status_code == 400
    held = lesson(client, teacher, sid, "2026-12-10T16:00:00", status="done")
    assert client.post(f"/api/lessons/{held['id']}/cancel", headers=parent).status_code == 400


def test_another_family_cannot_cancel(client, teacher):
    sid, _, _ = family(client, teacher)
    planned = lesson(client, teacher, sid, "2026-12-20T16:00:00")
    stranger, _ = enrolled_student(client, teacher, "x@example.com", "דן")
    assert client.post(f"/api/lessons/{planned['id']}/cancel", headers=stranger).status_code == 404


def test_held_lessons_are_charged_at_the_price_of_the_day(client, teacher):
    sid, _, parent = family(client, teacher)  # no own price: the studio default (150)
    first = lesson(client, teacher, sid, "2026-12-01T16:00:00", status="done")
    client.put("/api/billing/settings", headers=teacher, json={"default_lesson_price": 180})
    lesson(client, teacher, sid, "2026-12-08T16:00:00", status="done")
    assert sorted(e["amount"] for e in ledger(client, parent, sid)["entries"]) == [150, 180]

    # Undoing a lesson removes its charge.
    client.patch(f"/api/lessons/{first['id']}", headers=teacher, json={"status": "cancelled_by_teacher"})
    assert ledger(client, parent, sid)["family"]["charged"] == 180
    client.delete(f"/api/lessons/{first['id']}", headers=teacher)
    assert ledger(client, parent, sid)["family"]["charged"] == 180


def test_logging_a_lesson_fills_in_the_planned_one(client, teacher):
    sid, _, _ = family(client, teacher)
    planned = lesson(client, teacher, sid, "2026-12-14T16:00:00")
    logged = lesson(client, teacher, sid, "2026-12-14T18:00:00", status="done")
    assert logged["id"] == planned["id"] and logged["starts_at"].startswith("2026-12-14T16:00")
    assert len(client.get(f"/api/students/{sid}/lessons", headers=teacher).json()) == 1


def test_siblings_share_one_balance_and_payments_reduce_it(client, teacher):
    dan = client.post("/api/students", headers=teacher, json={"name": "דן", "lesson_price": 100}).json()
    maya = client.post("/api/students", headers=teacher, json={"name": "מאיה", "lesson_price": 150}).json()
    parent, _ = register(client, "parent", "yael@example.com", "יעל", family_code=dan["family_code"])
    client.post("/api/auth/link-child", headers=parent, json={"family_code": maya["family_code"]})
    lesson(client, teacher, dan["id"], "2026-12-07T15:00:00", status="done")
    lesson(client, teacher, maya["id"], "2026-12-07T16:00:00", status="done")

    res = client.post("/api/billing/payments", headers=teacher,
                      json={"student_id": dan["id"], "amount": 200, "paid_on": "2026-12-08", "method": "bit"})
    assert res.status_code == 201

    families = client.get("/api/billing/families", headers=teacher).json()
    assert len(families) == 1
    levi = families[0]
    assert {s["name"] for s in levi["students"]} == {"דן", "מאיה"} and levi["parent_names"] == ["יעל"]
    assert (levi["charged"], levi["paid"], levi["balance"]) == (250, 200, 50)
    # The same ledger, whichever child it is opened from.
    assert ledger(client, parent, maya["id"])["family"]["balance"] == 50
    assert ledger(client, parent, dan["id"])["entries"][0]["description"] == "תשלום (ביט)"

    client.delete(f"/api/billing/payments/{res.json()['id']}", headers=teacher)
    assert ledger(client, teacher, dan["id"])["family"]["balance"] == 250


def test_who_can_see_and_change_money(client, teacher):
    sid, student, parent = family(client, teacher)
    assert client.get(f"/api/billing/students/{sid}/ledger", headers=student).status_code == 403
    assert client.get("/api/billing/families", headers=parent).status_code == 403
    assert client.post("/api/billing/payments", headers=parent,
                       json={"student_id": sid, "amount": 50, "paid_on": "2026-12-01"}).status_code == 403
    other = client.post("/api/students", headers=teacher, json={"name": "דן"}).json()
    assert client.get(f"/api/billing/students/{other['id']}/ledger", headers=parent).status_code == 404


def test_approving_a_recorded_lesson_charges_it(client, teacher):
    from sqlmodel import Session
    from app.db import get_session
    from app.main import app
    from app.models import Lesson
    from app.services.lesson_summary import LessonDraft, approve

    sid, _, parent = family(client, teacher, price=130)
    planned = lesson(client, teacher, sid, "2026-12-16T09:00:00")
    session: Session = next(app.dependency_overrides[get_session]())
    approve(session, session.get(Lesson, planned["id"]), LessonDraft(learned="סולמות"))
    assert ledger(client, parent, sid)["family"]["charged"] == 130
