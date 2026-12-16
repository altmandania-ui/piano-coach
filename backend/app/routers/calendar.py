"""Reminders through the phone's calendar: a private link per user, and what it should remind about."""

import re
import secrets
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, field_validator
from sqlmodel import Session, select

from app.auth import current_user
from app.db import get_session
from app.models import CalendarFeed, User
from app.services.calendar_feed import build_feed

router = APIRouter(prefix="/calendar", tags=["calendar and reminders"])

ALARMS = {None, 15, 30, 60, 180, 1440}


class CalendarSettings(BaseModel):
    feed_path: str
    lesson_alarm_minutes: int | None
    practice_days: list[int]
    practice_time: str | None


class CalendarSettingsIn(BaseModel):
    lesson_alarm_minutes: int | None = 60
    practice_days: list[int] = []
    practice_time: str | None = None

    @field_validator("lesson_alarm_minutes")
    @classmethod
    def known_alarm(cls, v):
        if v not in ALARMS:
            raise ValueError("בחרו תזכורת מהרשימה")
        return v

    @field_validator("practice_days")
    @classmethod
    def weekdays(cls, v):
        if any(d < 0 or d > 6 for d in v):
            raise ValueError("יום לא תקין")
        return sorted(set(v))

    @field_validator("practice_time")
    @classmethod
    def clock(cls, v):
        if v and not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", v):
            raise ValueError("שעה לא תקינה")
        return v or None


def _feed(session: Session, user: User) -> CalendarFeed:
    feed = session.get(CalendarFeed, user.id)
    if not feed:
        feed = CalendarFeed(user_id=user.id, token=secrets.token_urlsafe(24))
        session.add(feed)
        session.commit()
        session.refresh(feed)
    return feed


def _out(feed: CalendarFeed) -> CalendarSettings:
    return CalendarSettings(feed_path=f"/api/calendar/feed/{feed.token}.ics", lesson_alarm_minutes=feed.lesson_alarm_minutes,
                            practice_days=[int(d) for d in feed.practice_days.split(",") if d],
                            practice_time=feed.practice_time)


@router.get("/settings", response_model=CalendarSettings)
def get_settings(user: User = Depends(current_user), session: Session = Depends(get_session)):
    return _out(_feed(session, user))


@router.put("/settings", response_model=CalendarSettings)
def save_settings(data: CalendarSettingsIn, user: User = Depends(current_user), session: Session = Depends(get_session)):
    feed = _feed(session, user)
    feed.lesson_alarm_minutes = data.lesson_alarm_minutes
    feed.practice_days = ",".join(map(str, data.practice_days))
    feed.practice_time = data.practice_time
    session.add(feed)
    session.commit()
    session.refresh(feed)
    return _out(feed)


@router.post("/reset", response_model=CalendarSettings)
def reset_link(user: User = Depends(current_user), session: Session = Depends(get_session)):
    """A new secret link: calendars subscribed with the old one stop updating."""
    feed = _feed(session, user)
    feed.token = secrets.token_urlsafe(24)
    session.add(feed)
    session.commit()
    session.refresh(feed)
    return _out(feed)


@router.get("/feed/{token}.ics")
def calendar_feed(token: str, session: Session = Depends(get_session)):
    """No login here: calendar apps can't sign in, so the secret in the link is the key."""
    feed = session.exec(select(CalendarFeed).where(CalendarFeed.token == token)).first()
    user = session.get(User, feed.user_id) if feed else None
    if not feed or not user:
        raise HTTPException(404, "הקישור הזה כבר לא פעיל")
    body = build_feed(session, user, feed, datetime.now(timezone.utc))
    return Response(body, media_type="text/calendar; charset=utf-8",
                    headers={"Content-Disposition": 'inline; filename="pipo.ics"', "Cache-Control": "private, max-age=900"})
