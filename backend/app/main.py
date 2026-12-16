from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from app.db import init_db
from app.errors import AppError
from app.routers import (
    assignments, auth, billing, calendar, lesson_recording, lessons, messages, moods, schedule, sessions, students,
    studio, today,
)


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(title="Pipo API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api")
app.include_router(students.router, prefix="/api")
app.include_router(sessions.router, prefix="/api")
app.include_router(assignments.router, prefix="/api")
app.include_router(lessons.router, prefix="/api")
app.include_router(billing.router, prefix="/api")
app.include_router(messages.router, prefix="/api")
app.include_router(studio.router, prefix="/api")
app.include_router(schedule.router, prefix="/api")
app.include_router(today.router, prefix="/api")
app.include_router(lesson_recording.router, prefix="/api")
app.include_router(calendar.router, prefix="/api")
app.include_router(moods.router, prefix="/api")



@app.exception_handler(AppError)
async def app_error(_: Request, exc: AppError):
    return JSONResponse({"detail": exc.detail}, status_code=exc.status_code)


@app.get("/api/health")
def health():
    return {"status": "ok"}
