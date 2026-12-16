"""Save the demo studio's API answers to one JSON file, for the static demo on GitHub Pages.

    cd backend && .venv/bin/python -m app.demo_snapshot ../frontend/src/demo/snapshot.json

The demo is built in a throwaway in-memory database (the seed's invented people, never real data), then
the frontend's GET requests are made as the teacher, a parent and a student, and their answers are stored
by account and path. The static build answers from this file instead of a server.
"""

import json
import re
import sys
import tempfile
from datetime import date, timedelta
from pathlib import Path

from fastapi.testclient import TestClient
from sqlmodel import Session, SQLModel, create_engine
from sqlmodel.pool import StaticPool

from app import seed, storage
from app.db import get_session
from app.main import app

ACCOUNTS = {"teacher": seed.TEACHER_EMAIL, "parent": "parent@example.com", "student": "noa@example.com"}

COMMON = ["/auth/me", "/auth/status", "/studio/location", "/messages/unread", "/messages/threads", "/students",
          "/sessions", "/calendar/settings"]
TEACHER_ONLY = ["/today", "/needs", "/billing/families", "/billing/settings", "/schedule/weekly", "/schedule/hours",
                "/schedule/holidays", "/schedule/settings"]
PER_STUDENT = ["/students/{id}", "/students/{id}/assignments", "/students/{id}/homework", "/students/{id}/lessons",
               "/students/{id}/week", "/students/{id}/report", "/students/{id}/needs", "/students/{id}/program",
               "/students/{id}/availability", "/sessions?student_id={id}", "/billing/students/{id}/ledger",
               "/messages/students/{id}"]


def _get(client: TestClient, headers: dict, path: str):
    res = client.get(f"/api{path}", headers=headers)
    if res.status_code == 200:
        return res.json()
    try:
        detail = res.json().get("detail")
    except ValueError:
        detail = None
    return {"__status": res.status_code, "detail": detail}


def snapshot() -> dict:
    with tempfile.TemporaryDirectory() as tmp:
        storage.UPLOAD_DIR = Path(tmp)
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        SQLModel.metadata.create_all(engine)
        with Session(engine) as session:
            seed.build_demo(session)

        def override():
            with Session(engine) as s:
                yield s

        app.dependency_overrides[get_session] = override
        client = TestClient(app)
        today = date.today()
        out: dict = {"built": today.isoformat(), "accounts": {}}
        for role, email in ACCOUNTS.items():
            token = client.post("/api/auth/login", json={"email": email, "password": seed.PASSWORD}).json()["token"]
            headers = {"Authorization": f"Bearer {token}"}
            answers: dict = {}
            for path in COMMON + (TEACHER_ONLY if role == "teacher" else []):
                answers[path] = _get(client, headers, path)
            students = answers["/students"] if isinstance(answers["/students"], list) else []
            for student in students:
                sid = student["id"]
                for template in PER_STUDENT:
                    path = template.format(id=sid)
                    answers[path] = _get(client, headers, path)
                # every face of the last year: the demo filters them by month itself
                answers[f"/students/{sid}/moods"] = _get(
                    client, headers, f"/students/{sid}/moods?start={today - timedelta(days=366)}&end={today}")
                lessons = answers[f"/students/{sid}/lessons"]
                for lesson in lessons if isinstance(lessons, list) else []:
                    if lesson.get("status") == "done":
                        answers[f"/lessons/{lesson['id']}/recording"] = _get(client, headers, f"/lessons/{lesson['id']}/recording")
            out["accounts"][role] = answers
        app.dependency_overrides.clear()
        return out


if __name__ == "__main__":
    target = Path(sys.argv[1] if len(sys.argv) > 1 else "demo-snapshot.json")
    target.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(snapshot(), ensure_ascii=False, separators=(",", ":"))
    # The seed's phone numbers are made up but look real; on a public page they could be somebody's. Blank them.
    text = re.sub(r"\+?(972-?|0)5\d-?\d{7}", "050-0000000", text)
    target.write_text(text)
    print(f"Saved {target} ({target.stat().st_size // 1024} KB)")
