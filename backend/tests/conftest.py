import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session, SQLModel, create_engine
from sqlmodel.pool import StaticPool

from app import storage
from app.db import get_session
from app.main import app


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


def register(client, role, email, name="Test", family_code=None, password="secret-pass-1"):
    res = client.post("/api/auth/register", json={
        "name": name, "email": email, "password": password, "role": role, "family_code": family_code,
    })
    assert res.status_code == 201, res.json()
    body = res.json()
    return {"Authorization": f"Bearer {body['token']}"}, body["user"]


@pytest.fixture
def teacher(client):
    headers, _ = register(client, "teacher", "teacher@example.com", "המורה")
    return headers


def enrolled_student(client, teacher, email, name="Test"):
    """The teacher onboards a student, then the student signs up with the family code."""
    record = client.post("/api/students", json={"name": name}, headers=teacher).json()
    return register(client, "student", email, name, family_code=record["family_code"])
