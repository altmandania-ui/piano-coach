from fastapi.testclient import TestClient
from sqlmodel import Session, SQLModel, create_engine
from sqlmodel.pool import StaticPool

from app.db import get_session
from app.main import app


def make_client() -> TestClient:
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    SQLModel.metadata.create_all(engine)

    def override():
        with Session(engine) as s:
            yield s

    app.dependency_overrides[get_session] = override
    return TestClient(app)


def test_health():
    assert make_client().get("/api/health").json() == {"status": "ok"}


def test_create_student_and_upload_recording(tmp_path, monkeypatch):
    from app.routers import sessions

    monkeypatch.setattr(sessions, "UPLOAD_DIR", tmp_path)
    client = make_client()

    student = client.post("/api/students", json={"name": "Noa", "level": "beginner"}).json()
    res = client.post(
        "/api/sessions",
        data={"student_id": str(student["id"])},
        files={"audio": ("take1.webm", b"fake-audio", "audio/webm")},
    )
    assert res.status_code == 201
    assert res.json()["status"] == "analyzed"
    assert len(client.get(f"/api/sessions?student_id={student['id']}").json()) == 1
