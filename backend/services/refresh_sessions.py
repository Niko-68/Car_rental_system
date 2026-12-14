import hashlib
import os
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, Request, Response
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from models import RefreshSession, User

COOKIE = "rental_refresh"
REFRESH_DAYS = 7
COOKIE_SECURE = os.getenv("REFRESH_COOKIE_SECURE", "false").lower() in ("true", "1", "yes")


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _new_token() -> str:
    return secrets.token_urlsafe(48)


def check_refresh_origin(request: Request) -> None:
    # Cookie-authenticated endpoints accept the configured frontend or the API's
    # own origin (Swagger). Non-browser clients without Origin are also allowed.
    origin = request.headers.get("origin")
    allowed = {
        item.strip().rstrip("/")
        for item in os.getenv("FRONTEND_ORIGIN", "http://localhost:5173").split(",")
    }
    allowed.add("http://127.0.0.1:5173")
    allowed.add(str(request.base_url).rstrip("/"))
    if origin is not None and origin not in allowed:
        raise HTTPException(403, "Origin not allowed")


def _set_cookie(response: Response, token: str, expires_at: datetime) -> None:
    response.set_cookie(
        key=COOKIE,
        value=token,
        max_age=max(0, int((expires_at - _now()).total_seconds())),
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
        path="/auth",
    )
    response.headers["Cache-Control"] = "no-store"


def _read_cookie(request: Request) -> str | None:
    token = request.cookies.get(COOKIE)
    if not token or len(token) > 256:
        return None
    return token


def issue_refresh_session(db: Session, user: User, request: Request, response: Response) -> None:
    old = _read_cookie(request)
    if old:
        db.execute(delete(RefreshSession).where(RefreshSession.token_hash == _hash(old)))
    db.execute(delete(RefreshSession).where(RefreshSession.expires_at <= _now()))
    token = _new_token()
    expires = _now() + timedelta(days=REFRESH_DAYS)
    db.add(RefreshSession(token_hash=_hash(token), user_id=user.id, expires_at=expires))
    db.commit()
    _set_cookie(response, token, expires)


def rotate_refresh_session(db: Session, request: Request, response: Response) -> User:
    token = _read_cookie(request)
    if not token:
        raise HTTPException(401, "Refresh token missing")

    # Lock the matching row so that the same refresh token cannot be rotated twice.
    session = db.execute(
        select(RefreshSession)
        .where(RefreshSession.token_hash == _hash(token))
        .with_for_update()
    ).scalar_one_or_none()
    if session is None:
        raise HTTPException(401, "Invalid refresh token")

    user = db.get(User, session.user_id)
    if session.expires_at <= _now() or user is None:
        db.delete(session)
        db.commit()
        raise HTTPException(401, "Refresh session expired")

    new_token = _new_token()
    expires = session.expires_at  # Fixed seven-day session; rotation does not extend it.
    session.token_hash = _hash(new_token)
    db.commit()
    _set_cookie(response, new_token, expires)
    return user


def revoke_refresh_session(db: Session, request: Request, response: Response) -> None:
    token = _read_cookie(request)
    if token:
        db.execute(delete(RefreshSession).where(RefreshSession.token_hash == _hash(token)))
        db.commit()
    response.delete_cookie(
        COOKIE, path="/auth", httponly=True, secure=COOKIE_SECURE, samesite="lax"
    )
    response.headers["Cache-Control"] = "no-store"
