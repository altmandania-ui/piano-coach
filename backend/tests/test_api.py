from .conftest import enrolled_student, register
from app.analysis.synth import PIECE, synthesize, write_midi


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_recording_without_score(client, teacher, tmp_path):
    student, user = enrolled_student(client, teacher, "s@example.com", "נועה")
    sid = user["students"][0]["id"]
    wav = synthesize(tmp_path / "take.wav").read_bytes()
    res = client.post("/api/sessions", data={"student_id": str(sid)},
                      files={"audio": ("take.wav", wav, "audio/wav")}, headers=student)
    assert res.status_code == 201
    assert res.json()["status"] == "analyzed"
    assert "לא צורף תו" in res.json()["summary"]


def test_full_flow_teacher_report(client, teacher, tmp_path):
    noa = client.post("/api/students", json={"name": "Noa", "level": "beginner"}, headers=teacher).json()
    student, _ = register(client, "student", "s@example.com", "Noa", family_code=noa["family_code"])
    assignment = client.post("/api/students/assignments",
                             json={"student_id": noa["id"], "piece_title": "Scale study"}, headers=teacher).json()

    midi = write_midi(tmp_path / "piece.mid").read_bytes()
    res = client.post(f"/api/assignments/{assignment['id']}/reference",
                      files={"midi": ("piece.mid", midi, "audio/midi")}, headers=teacher)
    assert res.status_code == 200 and res.json()["reference_midi_path"]

    # Two takes, both with wrong notes in bar 3 -> bar 3 is a recurring problem.
    wrong = [(b, beat, p + 2 if b == 3 and p > 55 else p, n) for b, beat, p, n in PIECE]
    for i in range(2):
        wav = synthesize(tmp_path / f"take{i}.wav", notes=wrong).read_bytes()
        res = client.post("/api/sessions",
                          data={"student_id": str(noa["id"]), "assignment_id": str(assignment["id"])},
                          files={"audio": (f"take{i}.wav", wav, "audio/wav")}, headers=student)
        assert res.status_code == 201
        assert res.json()["status"] == "analyzed", res.json()
        assert res.json()["accuracy_percent"] < 100

    report = client.get(f"/api/students/{noa['id']}/report", headers=teacher).json()
    piece = report["pieces"][0]
    assert report["total_recordings"] == 2
    assert piece["piece_title"] == "Scale study"
    assert 3 in piece["recurring_problem_bars"]
    assert piece["latest_suggestions"]


def test_reference_rejects_non_midi(client, teacher):
    noa = client.post("/api/students", json={"name": "Noa"}, headers=teacher).json()
    assignment = client.post("/api/students/assignments",
                             json={"student_id": noa["id"], "piece_title": "X"}, headers=teacher).json()
    res = client.post(f"/api/assignments/{assignment['id']}/reference",
                      files={"midi": ("x.mid", b"not midi", "audio/midi")}, headers=teacher)
    assert res.status_code == 400
