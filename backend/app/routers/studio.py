"""Where lessons happen: the teacher's address, with links for Waze and Google Maps."""

from urllib.parse import quote

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from app.auth import current_user, require_teacher
from app.db import get_session
from app.models import User
from app.services.billing import studio_settings

router = APIRouter(prefix="/studio", tags=["studio"])


class LocationIn(BaseModel):
    address: str | None = Field(None, max_length=200)
    address_note: str | None = Field(None, max_length=200)


class LocationOut(LocationIn):
    waze_url: str | None
    maps_url: str | None
    teacher_name: str | None = None  # the studio's (single) teacher, e.g. for "המשימה של ילנה"


def _out(session: Session, address: str | None, note: str | None) -> LocationOut:
    q = quote(address) if address else None
    teacher = session.exec(select(User).where(User.role == "teacher").order_by(User.id)).first()
    return LocationOut(
        address=address, address_note=note, teacher_name=teacher.name if teacher else None,
        waze_url=f"https://waze.com/ul?q={q}&navigate=yes" if q else None,
        maps_url=f"https://www.google.com/maps/search/?api=1&query={q}" if q else None,
    )


@router.get("/location", response_model=LocationOut)
def get_location(_: User = Depends(current_user), session: Session = Depends(get_session)):
    settings = studio_settings(session)
    return _out(session, settings.address, settings.address_note)


@router.put("/location", response_model=LocationOut)
def set_location(data: LocationIn, _: User = Depends(require_teacher), session: Session = Depends(get_session)):
    settings = studio_settings(session)
    settings.address = (data.address or "").strip() or None
    settings.address_note = (data.address_note or "").strip() or None
    session.add(settings)
    session.commit()
    return _out(session, settings.address, settings.address_note)
