from .conftest import enrolled_student, register
from app.analysis.synth import PIECE, synthesize, write_midi


def setup_family(client, teacher):
    noa = client.post("/api/students", json={"name": "נועה"}, headers=teacher).json()
    student, _ = register(client, "student", "s@example.com", "נועה", family_code=noa["family_code"])
    parent, _ = register(client, "parent", "p@example.com", "אמא", family_code=noa["family_code"])
    return noa["id"], student, parent


def test_lesson_log_private_note_is_teacher_only(client, teacher):
    sid, student, parent = setup_family(client, teacher)
    res = client.post(f"/api/students/{sid}/lessons", headers=teacher, json={
        "starts_at": "2026-12-14T16:00:00", "status": "done",
        "learned": "סולם סול מז'ור, התחלנו את הוולס", "private_note": "קצת מתוסכלת היום"})
    assert res.status_code == 201

    for headers in (student, parent):
        lesson = client.get(f"/api/students/{sid}/lessons", headers=headers).json()[0]
        assert lesson["learned"].startswith("סולם")
        assert lesson["private_note"] is None
    assert client.get(f"/api/students/{sid}/lessons", headers=teacher).json()[0]["private_note"] == "קצת מתוסכלת היום"

    # Families can't write lessons.
    assert client.post(f"/api/students/{sid}/lessons", headers=parent,
                       json={"starts_at": "2026-12-21T16:00:00"}).status_code == 403


def test_homework_reps_by_student_complete_the_task(client, teacher):
    sid, student, parent = setup_family(client, teacher)
    lesson = client.post(f"/api/students/{sid}/lessons", headers=teacher, json={"starts_at": "2026-12-14T16:00:00"}).json()
    task = client.post(f"/api/students/{sid}/homework", headers=teacher, json={
        "title": "תיבות 5–8, יד ימין, לאט", "lesson_id": lesson["id"], "goal_reps": 2}).json()

    assert client.patch(f"/api/homework/{task['id']}", headers=student, json={"done_reps": 1}).json()["completed"] is False
    assert client.patch(f"/api/homework/{task['id']}", headers=student, json={"done_reps": 2}).json()["completed"] is True
    # The student can't rewrite the task itself.
    assert client.patch(f"/api/homework/{task['id']}", headers=student, json={"goal_reps": 1}).status_code == 403
    # It shows on the lesson, for the parent too.
    lesson = client.get(f"/api/students/{sid}/lessons", headers=parent).json()[0]
    assert lesson["homework"][0]["title"].startswith("תיבות")


def test_other_family_cannot_touch_homework(client, teacher):
    sid, _, _ = setup_family(client, teacher)
    task = client.post(f"/api/students/{sid}/homework", headers=teacher, json={"title": "x"}).json()
    stranger, _ = enrolled_student(client, teacher, "other@example.com", "דן")
    assert client.patch(f"/api/homework/{task['id']}", headers=stranger, json={"done_reps": 3}).status_code == 404
    assert client.get(f"/api/students/{sid}/homework", headers=stranger).status_code == 404


def test_drill_from_recording_targets_the_problem_bars(client, teacher, tmp_path):
    sid, student, _ = setup_family(client, teacher)
    assignment = client.post("/api/students/assignments", headers=teacher,
                             json={"student_id": sid, "piece_title": "סולם"}).json()
    client.post(f"/api/assignments/{assignment['id']}/reference", headers=teacher,
                files={"midi": ("p.mid", write_midi(tmp_path / "p.mid").read_bytes(), "audio/midi")})
    wrong = [(b, beat, p + 2 if b == 3 and p > 55 else p, n) for b, beat, p, n in PIECE]
    rec = client.post("/api/sessions", headers=student,
                      data={"student_id": str(sid), "assignment_id": str(assignment["id"])},
                      files={"audio": ("t.wav", synthesize(tmp_path / "t.wav", notes=wrong).read_bytes(), "audio/wav")}).json()

    task = client.post(f"/api/sessions/{rec['id']}/drill", headers=student).json()
    assert task["bar_from"] <= 3 <= task["bar_to"]
    assert task["tempo_bpm"] == 72  # 60% of 120
    assert task["title"].startswith("סולם:")


def test_program_items(client, teacher):
    sid, student, _ = setup_family(client, teacher)
    for title, kind in [("ולס בלה מינור", "piece"), ("סולמות עם 2 דיאזים", "technique")]:
        assert client.post(f"/api/students/{sid}/program", headers=teacher,
                           json={"title": title, "kind": kind, "term": "סמסטר א"}).status_code == 201
    items = client.get(f"/api/students/{sid}/program", headers=student).json()
    assert [i["title"] for i in items] == ["ולס בלה מינור", "סולמות עם 2 דיאזים"]
    done = client.patch(f"/api/program/{items[0]['id']}", headers=teacher, json={"status": "done"}).json()
    assert done["status"] == "done"
    assert client.patch(f"/api/program/{items[0]['id']}", headers=student, json={"status": "planned"}).status_code == 403


def test_homework_hand_directions_and_due_date_round_trip(client, teacher):
    sid, student, _ = setup_family(client, teacher)
    task = client.post(f"/api/students/{sid}/homework", headers=teacher, json={
        "title": "תיבות 1–4", "hand": "יד ימין", "directions": "לאט, עם מטרונום על 60",
        "due_at": "2026-12-21T16:00:00"}).json()
    assert (task["hand"], task["directions"], task["due_at"]) == (
        "יד ימין", "לאט, עם מטרונום על 60", "2026-12-21T16:00:00")

    task = client.patch(f"/api/homework/{task['id']}", headers=teacher, json={
        "hand": "שתי ידיים", "directions": "ברצף, בלי לעצור", "due_at": "2026-12-28T17:30:00"}).json()
    assert (task["hand"], task["directions"], task["due_at"]) == (
        "שתי ידיים", "ברצף, בלי לעצור", "2026-12-28T17:30:00")
    [listed] = client.get(f"/api/students/{sid}/homework", headers=student).json()
    assert listed["hand"] == "שתי ידיים"
    # Only the teacher sets the instructions.
    assert client.patch(f"/api/homework/{task['id']}", headers=student, json={"hand": "יד שמאל"}).status_code == 403
    assert client.post(f"/api/students/{sid}/homework", headers=teacher,
                       json={"title": "x", "hand": "י" * 31}).status_code == 422


def test_recording_can_be_linked_to_own_homework_only(client, teacher):
    sid, student, _ = setup_family(client, teacher)
    assignment = client.post("/api/students/assignments", headers=teacher,
                             json={"student_id": sid, "piece_title": "סולם"}).json()
    task = client.post(f"/api/students/{sid}/homework", headers=teacher,
                       json={"title": "סולם", "assignment_id": assignment["id"]}).json()
    other_sid = client.post("/api/students", json={"name": "דן"}, headers=teacher).json()["id"]
    other_task = client.post(f"/api/students/{other_sid}/homework", headers=teacher, json={"title": "x"}).json()

    audio = {"audio": ("take.webm", b"not audio", "audio/webm")}
    res = client.post("/api/sessions", headers=student, files=audio,
                      data={"student_id": str(sid), "homework_id": str(other_task["id"])})
    assert res.status_code == 404
    rec = client.post("/api/sessions", headers=student, files=audio,
                      data={"student_id": str(sid), "homework_id": str(task["id"])}).json()
    # The homework's piece is taken when no assignment is given.
    assert (rec["homework_id"], rec["assignment_id"]) == (task["id"], assignment["id"])
