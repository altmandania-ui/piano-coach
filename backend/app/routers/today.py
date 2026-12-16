"""The teacher's home screen."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlmodel import Session

from app.auth import require_teacher
from app.db import get_session
from app.models import User
from app.services.today import Today, today_view

router = APIRouter(tags=["today"])


@router.get("/today", response_model=Today)
def today(_: User = Depends(require_teacher), session: Session = Depends(get_session)):
    return today_view(session, datetime.now(timezone.utc))
