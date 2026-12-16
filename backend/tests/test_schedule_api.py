from datetime import date

from app.services.timetable import generate_year

from .conftest import register

H = 60


def setup(client, teacher):
    noa = client.post("/api/students", json={"name": "נועה"}, headers=teacher).json()
    dan = client.post("/api/students", json={"name": "דן", "lesson_minutes": 30}, headers=teacher).json()
    parent, _ = register(client, "parent", "p@example.com", "אמא", family_code=noa["family_code"])
    client.put("/api/schedule/hours", headers=teacher, json=[
        {"weekday": d, "start_min": 14 * H, "end_min": 19 * H} for d in range(5)])
    return noa, dan, parent


def test_parent_sets_availability_only_for_own_child(client, teacher):
    noa, dan, parent = setup(client, teacher)
    windows = [{"weekday": 1, "start_min": 16 * H, "end_min": 17 * H}]
    assert client.put(f"/api/students/{noa['id']}/availability", json=windows, headers=parent).status_code == 200
    assert client.put(f"/api/students/{dan['id']}/availability", json=windows, headers=parent).status_code == 404
    bad = [{"weekday": 1, "start_min": 17 * H, "end_min": 16 * H}]
    assert client.put(f"/api/students/{noa['id']}/availability", json=bad, headers=parent).status_code == 422


def test_solve_approve_and_family_sees_only_own_slot(client, teacher):
    noa, dan, parent = setup(client, teacher)
    client.put(f"/api/students/{noa['id']}/availability", headers=parent,
               json=[{"weekday": 1, "start_min": 16 * H, "end_min": 17 * H}])
    client.put(f"/api/students/{dan['id']}/availability", headers=teacher,
               json=[{"weekday": 1, "start_min": 16 * H, "end_min": 18 * H}])
    proposal = client.post("/api/schedule/solve", headers=teacher).json()
    assert proposal["unplaced"] == []
    by = {s["student_id"]: s for s in proposal["slots"]}
    assert by[noa["id"]]["start_min"] == 16 * H  # Noa's only option
    assert by[dan["id"]]["start_min"] >= 16 * H + 45  # Dan after her, no overlap

    saved = client.put("/api/schedule/weekly", headers=teacher, json=[
        {"student_id": s["student_id"], "weekday": s["weekday"], "start_min": s["start_min"]} for s in proposal["slots"]]).json()
    assert len(saved) == 2
    mine = client.get("/api/schedule/weekly", headers=parent).json()
    assert [s["student_id"] for s in mine] == [noa["id"]]
    assert mine[0]["label"].startswith("יום שני")


def test_overlapping_manual_timetable_is_rejected(client, teacher):
    noa, dan, _ = setup(client, teacher)
    res = client.put("/api/schedule/weekly", headers=teacher, json=[
        {"student_id": noa["id"], "weekday": 2, "start_min": 16 * H},
        {"student_id": dan["id"], "weekday": 2, "start_min": 16 * H + 30}])
    assert res.status_code == 400
    assert "חפיפה" in res.json()["detail"]


def test_only_teacher_runs_the_solver(client, teacher):
    _, _, parent = setup(client, teacher)
    assert client.post("/api/schedule/solve", headers=parent).status_code == 403
    assert client.put("/api/schedule/hours", headers=parent, json=[]).status_code == 403


def test_generate_year_skips_holidays_and_keeps_logged_lessons(client, teacher):
    noa, _, parent = setup(client, teacher)
    client.put("/api/schedule/settings", headers=teacher,
               json={"year_start": "2027-01-03", "year_end": "2027-01-31", "buffer_minutes": 0})
    client.post("/api/schedule/holidays", headers=teacher,
                json={"name": "חופשה", "start_date": "2027-01-10", "end_date": "2027-01-16"})
    client.put("/api/schedule/weekly", headers=teacher,
               json=[{"student_id": noa["id"], "weekday": 1, "start_min": 16 * H}])  # Mondays
    res = client.post("/api/schedule/generate-year", headers=teacher)
    assert res.status_code == 200
    lessons = client.get(f"/api/students/{noa['id']}/lessons", headers=parent).json()
    dates = sorted(l["starts_at"][:16] for l in lessons)
    # Mondays in Jan 2027: 4, 11 (holiday), 18, 25
    assert dates == ["2027-01-04T16:00", "2027-01-18T16:00", "2027-01-25T16:00"]

    # Regenerating doesn't duplicate, and a lesson already marked done is kept.
    done_id = next(l["id"] for l in lessons if l["starts_at"].startswith("2027-01-04"))
    client.patch(f"/api/lessons/{done_id}", headers=teacher, json={"status": "done", "learned": "x"})
    client.post("/api/schedule/generate-year", headers=teacher)
    lessons = client.get(f"/api/students/{noa['id']}/lessons", headers=parent).json()
    assert len(lessons) == 3
    assert any(l["id"] == done_id and l["status"] == "done" for l in lessons)


def test_generate_starts_from_today_mid_year(client, teacher):
    noa, _, _ = setup(client, teacher)
    client.put("/api/schedule/settings", headers=teacher,
               json={"year_start": "2027-01-01", "year_end": "2027-01-31"})
    client.put("/api/schedule/weekly", headers=teacher,
               json=[{"student_id": noa["id"], "weekday": 1, "start_min": 16 * H}])
    from app.db import get_session
    from app.main import app
    session = next(app.dependency_overrides[get_session]())
    assert generate_year(session, today=date(2027, 1, 20)) == 1  # only Monday the 25th is left
