# Pipo (פיפו) 🐧🎹

> A college project (a study exercise, not a real business). Payments are tracked only, and all data is demo data.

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
  app/analysis/          Audio analysis: recording vs. score (see below)
  tests/                 pytest
frontend/   React + TypeScript + Vite
  src/pages/TeacherDashboard.tsx   teacher view: students and practice reports
  src/pages/StudentPractice.tsx    student view: record and send a recording
```

## Running locally

You need [uv](https://docs.astral.sh/uv/), Node 20+ and **ffmpeg** (`brew install ffmpeg`; it converts browser recordings, which are webm/mp4, to WAV).

```bash
# Backend: http://localhost:8000 (API docs at /docs)
cd backend
uv sync
uv run uvicorn app.main:app --reload

# Frontend: http://localhost:5173 (forwards /api to the backend)
cd frontend
npm install
npm run dev
# On a phone on the same Wi-Fi: npm run dev:phone, then open the https Network address it prints.
# (Phones allow the microphone only on https; accept the certificate warning once.)
```

Demo studio: `cd backend && uv run python -m app.seed --reset` loads a full demo (9 students, lessons, homework,
timetable, analysed recordings). Accounts and a class walkthrough are in [docs/demo.md](docs/demo.md).
`--reset` wipes the local database first.

Tests: `cd backend && uv run pytest`

### Accounts and roles

- **Teacher** (one per app): the first account can sign up as the teacher. She manages students, assignments and scores.
- **Student**: records practice and sees their own progress. Signs up with the family code the teacher gives when she onboards them.
- **Parent**: signs up with their child's family code and sees the child's assignments and recordings (read only). More children can be added with their codes.

## How the analysis works

The teacher attaches the piece's score to an assignment as a **MIDI file**. When the student sends a recording:

1. The recording is converted to mono WAV and the silence at the start and end is trimmed.
2. Chroma features (energy per pitch class) are computed for the recording and built from the score, then aligned with **DTW** (dynamic time warping). This tells us which moment in the recording matches each moment in the score, even if the student played slower or stopped.
3. From the alignment:
   - **Notes**: every expected note is checked in the recording's spectrum (CQT) at the aligned time. Notes that aren't heard are reported as "missed or wrong" with their bar number.
   - **Timing**: the time the student took per bar is compared with the score, which catches hesitations, stops and rushing, plus the overall tempo.
   - **Bars**: bars whose harmony matches the score poorly.
4. The result has an accuracy %, a tempo %, mistakes per bar, problem bars and practice suggestions. The teacher's report combines all of a student's recordings and shows bars that keep going wrong.

**Limits (on purpose, to keep it simple):** this is signal processing, not full transcription. It can't always tell a wrong note from a missed one, and it doesn't report extra notes. Thresholds are in `app/analysis/analyzer.py` and are tested on synthesized recordings (`tests/test_analyzer.py`); they still need tuning on real piano recordings. A stronger next step would be a transcription model (e.g. basic-pitch) in place of the per-note check.

## Working together

Two of us work on this in parallel:
- Don't push to `main`. Create a branch (`git checkout -b feature/<name>`) and open a Pull Request.
- Run `git pull` on `main` before starting a branch.
- After pulling changes to `backend/app/models.py`, delete `backend/piano_coach.db`. The local database is recreated on startup (there are no migrations yet).

## Roadmap

- [x] Project skeleton: backend + frontend, students, recording upload, reports list
- [x] Assignments (pieces) with a reference score (MIDI)
- [x] Audio analysis: alignment to the score (DTW), missed/wrong notes, hesitations, tempo
- [x] Practice summaries for the teacher: recurring problem bars, progress over time
- [x] Practice recommendations for the student
- [x] Hebrew (RTL) interface, mobile-first design
- [x] Lesson log, homework in small steps (counted in clean repetitions), yearly learning programme
- [x] "Focused practice": bars flagged in a recording become a homework step
- [ ] Tune the analysis on real piano recordings; MusicXML scores
- [ ] Full transcription (e.g. basic-pitch) for extra/wrong-note detection
- [x] Logins and roles (teacher / student / parent)

## Demo on GitHub Pages

https://altmandania-ui.github.io/piano-coach/ is the frontend alone, with no server: it answers from
`frontend/src/demo/snapshot.json`, a snapshot of the invented demo studio (no real data). Sign in with one tap as the
teacher, a parent or a student. Changes stay in that browser tab; recordings get a stored analysis, not a real one.

- Build it locally: `cd frontend && npm run build:demo` (output in `dist-demo/`).
- Refresh the snapshot after changing the API or the seed:
  `cd backend && .venv/bin/python -m app.demo_snapshot ../frontend/src/demo/snapshot.json`
- `.github/workflows/pages.yml` deploys it on every push to `main`. One-time setup by the repository owner:
  Settings → Pages → Source: **GitHub Actions**.

