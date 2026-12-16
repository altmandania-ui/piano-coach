import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session, SQLModel, create_engine
from sqlmodel.pool import StaticPool

from app import storage
from app.db import get_session
from app.main import app

from .synth import PIECE, synthesize, write_midi


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(storage, "UPLOAD_DIR", tmp_path)
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    SQLModel.metadata.create_all(engine)

    def override():
        with Session(engine) as s:
            yield s

    app.dependency_overrides[get_session] = override
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_recording_without_score(client, tmp_path):
    student = client.post("/api/students", json={"name": "Noa"}).json()
    wav = synthesize(tmp_path / "take.wav").read_bytes()
    res = client.post("/api/sessions", data={"student_id": str(student["id"])},
                      files={"audio": ("take.wav", wav, "audio/wav")})
    assert res.status_code == 201
    assert res.json()["status"] == "analyzed"
    assert "No reference score" in res.json()["summary"]


def test_full_flow_teacher_report(client, tmp_path):
    student = client.post("/api/students", json={"name": "Noa", "level": "beginner"}).json()
    assignment = client.post("/api/students/assignments",
                             json={"student_id": student["id"], "piece_title": "Scale study"}).json()

    midi = write_midi(tmp_path / "piece.mid").read_bytes()
    res = client.post(f"/api/assignments/{assignment['id']}/reference",
                      files={"midi": ("piece.mid", midi, "audio/midi")})
    assert res.status_code == 200 and res.json()["reference_midi_path"]

    # Two takes, both with wrong notes in bar 3 -> bar 3 is a recurring problem.
    wrong = [(b, beat, p + 2 if b == 3 and p > 55 else p, n) for b, beat, p, n in PIECE]
    for i in range(2):
        wav = synthesize(tmp_path / f"take{i}.wav", notes=wrong).read_bytes()
        res = client.post("/api/sessions",
                          data={"student_id": str(student["id"]), "assignment_id": str(assignment["id"])},
                          files={"audio": (f"take{i}.wav", wav, "audio/wav")})
        assert res.status_code == 201
        assert res.json()["status"] == "analyzed", res.json()
        assert res.json()["accuracy_percent"] < 100

    report = client.get(f"/api/students/{student['id']}/report").json()
    piece = report["pieces"][0]
    assert report["total_recordings"] == 2
    assert piece["piece_title"] == "Scale study"
    assert 3 in piece["recurring_problem_bars"]
    assert piece["latest_suggestions"]


def test_reference_rejects_non_midi(client):
    student = client.post("/api/students", json={"name": "Noa"}).json()
    assignment = client.post("/api/students/assignments",
                             json={"student_id": student["id"], "piece_title": "X"}).json()
    res = client.post(f"/api/assignments/{assignment['id']}/reference",
                      files={"midi": ("x.mid", b"not midi", "audio/midi")})
    assert res.status_code == 400
