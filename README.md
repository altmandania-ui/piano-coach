# Piano Coach 🎹

A college project: an app that helps a piano teacher follow and manage what their students practise.

- **Student** records practice sessions in the app (from the browser microphone).
- **The app listens**: it analyses each recording to find wrong notes, missed notes and rhythm problems, and works out what the student should practise next.
- **Teacher** sees a dashboard per student, with summaries of where the student made mistakes.

## Structure

```
backend/    Python 3.12 + FastAPI + SQLModel (SQLite)
  app/main.py            API entry point
  app/models.py          Student, Assignment, PracticeSession
  app/routers/           REST endpoints (/api/students, /api/sessions)
  app/analysis/          Audio analysis (stub, see below)
  tests/                 pytest
frontend/   React + TypeScript + Vite
  src/pages/TeacherDashboard.tsx   teacher view: students and practice reports
  src/pages/StudentPractice.tsx    student view: record and send a recording
```

## Running locally

You need [uv](https://docs.astral.sh/uv/) and Node 20+.

```bash
# Backend: http://localhost:8000 (API docs at /docs)
cd backend
uv sync
uv run uvicorn app.main:app --reload

# Frontend: http://localhost:5173 (forwards /api to the backend)
cd frontend
npm install
npm run dev
```

Tests: `cd backend && uv run pytest`

## Roadmap

- [x] Project skeleton: backend + frontend, students, recording upload, reports list
- [ ] Assignments (pieces) and reference scores (MusicXML / MIDI)
- [ ] Audio analysis: note transcription (e.g. basic-pitch / librosa), alignment to the score (DTW), mistake detection
- [ ] Practice summaries for the teacher: recurring mistakes by bar, progress over time
- [ ] Practice recommendations for the student
- [ ] Logins and roles (teacher / student)
