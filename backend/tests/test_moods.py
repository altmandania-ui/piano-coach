from datetime import datetime, timedelta, timezone

from app.services.week import _local_day

from .conftest import enrolled_student, register


def test_child_marks_a_face_family_and_teacher_see_it(client, teacher):
    student, me = enrolled_student(client, teacher, "noa@example.com", "נועה")
    sid = me["students"][0]["id"]
    today = _local_day(datetime.now(timezone.utc))

    res = client.put(f"/api/students/{sid}/moods/{today}", json={"mood": "happy"}, headers=student)
    assert res.status_code == 200 and res.json() == {"day": str(today), "mood": "happy"}
    # a second choice the same day replaces the first
    client.put(f"/api/students/{sid}/moods/{today}", json={"mood": "great"}, headers=student)
    month = client.get(f"/api/students/{sid}/moods", params={"start": str(today - timedelta(days=30)), "end": str(today)},
                       headers=teacher).json()
    assert month == [{"day": str(today), "mood": "great"}]
    assert next(d for d in client.get(f"/api/students/{sid}/week", headers=student).json()["days"]
                if d["date"] == str(today))["mood"] == "great"

    # clearing the day
    client.put(f"/api/students/{sid}/moods/{today}", json={"mood": None}, headers=student)
    assert client.get(f"/api/students/{sid}/moods", params={"start": str(today), "end": str(today)}, headers=student).json() == []


def test_who_can_mark_and_what(client, teacher):
    student, me = enrolled_student(client, teacher, "noa@example.com", "נועה")
    sid = me["students"][0]["id"]
    today = _local_day(datetime.now(timezone.utc))
    url = f"/api/students/{sid}/moods/{today}"

    assert client.put(url, json={"mood": "happy"}, headers=teacher).status_code == 403
    assert client.put(url, json={"mood": "meh"}, headers=student).status_code == 400
    assert client.put(f"/api/students/{sid}/moods/{today + timedelta(days=1)}", json={"mood": "happy"},
                      headers=student).status_code == 400

    other = client.post("/api/students", json={"name": "דן"}, headers=teacher).json()
    stranger, _ = register(client, "parent", "dan-mom@example.com", "אמא של דן", family_code=other["family_code"])
    assert client.put(url, json={"mood": "happy"}, headers=stranger).status_code == 404
    assert client.get(f"/api/students/{sid}/moods", params={"start": str(today), "end": str(today)},
                      headers=stranger).status_code == 404
