"""Accounts: password hashing, login tokens and who may see which student."""

import hashlib
import hmac
import secrets

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlmodel import Session, select

from app.db import get_session
from app.models import AuthToken, ParentLink, User

_ITERATIONS = 240_000
_bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), _ITERATIONS).hex()
    return f"pbkdf2_sha256${_ITERATIONS}${salt}${digest}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, iterations, salt, digest = stored.split("$")
    except ValueError:
        return False
    candidate = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), int(iterations)).hex()
    return hmac.compare_digest(candidate, digest)


def issue_token(session: Session, user: User) -> str:
    token = secrets.token_urlsafe(32)
    session.add(AuthToken(token=token, user_id=user.id))
    session.commit()
    return token


def current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    session: Session = Depends(get_session),
) -> User:
    if creds is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "צריך להתחבר")
    row = session.get(AuthToken, creds.credentials)
    user = session.get(User, row.user_id) if row else None
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "פג תוקף ההתחברות. התחברו מחדש.")
    return user


def require_teacher(user: User = Depends(current_user)) -> User:
    if user.role != "teacher":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "רק המורה יכולה לעשות את זה")
    return user


def visible_student_ids(session: Session, user: User) -> set[int] | None:
    """Students this user may see. None means all of them (the teacher)."""
    if user.role == "teacher":
        return None
    if user.role == "student":
        return {user.student_id} if user.student_id else set()
    return set(session.exec(select(ParentLink.student_id).where(ParentLink.parent_user_id == user.id)).all())


def ensure_can_view(session: Session, user: User, student_id: int) -> None:
    allowed = visible_student_ids(session, user)
    if allowed is not None and student_id not in allowed:
        # 404 rather than 403, so other families' ids aren't confirmed to exist.
        raise HTTPException(status.HTTP_404_NOT_FOUND, "התלמיד/ה לא נמצא/ה")
