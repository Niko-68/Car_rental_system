import hashlib
import os
import secrets
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from dotenv import load_dotenv
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from database import get_db
from models import RefreshToken, User

load_dotenv()

SECRET_KEY = os.getenv("SECRET_KEY", "dev-secret-change-me-dev-secret-change-me")
ALGORITHM = "HS256"
EXPIRE_MINUTES = float(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "15"))  # short-lived access token
REFRESH_DAYS = float(os.getenv("REFRESH_TOKEN_EXPIRE_DAYS", "7"))
# A rotated refresh token reused within this window (two tabs refreshing at once) gets a 409;
# reused later, it is treated as theft and every session of that user is revoked.
ROTATION_GRACE_SECONDS = 10

bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode(), hashed.encode())
    except ValueError:
        return False


def create_token(user: User) -> str:
    payload = {
        "sub": str(user.id),
        "role": user.role,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=EXPIRE_MINUTES),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


# ---------- Refresh tokens ----------
def _utcnow() -> datetime:
    return datetime.utcnow()


def _hash_token(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()


def issue_refresh_token(db: Session, user: User) -> str:
    """Create a refresh token for the user and return the raw value (stored hashed). Caller commits."""
    now = _utcnow()
    db.query(RefreshToken).filter(RefreshToken.user_id == user.id, RefreshToken.expires_at < now).delete()
    raw = secrets.token_urlsafe(48)
    db.add(RefreshToken(user_id=user.id, token_hash=_hash_token(raw), expires_at=now + timedelta(days=REFRESH_DAYS)))
    db.flush()
    return raw


def revoke_all_refresh_tokens(db: Session, user_id: int) -> None:
    """Revoke every active refresh token of a user. Caller commits."""
    db.query(RefreshToken).filter(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None)).update(
        {RefreshToken.revoked_at: _utcnow()})


def revoke_refresh_token(db: Session, raw: str) -> None:
    """Revoke one refresh token (logout). Unknown tokens are ignored. Caller commits."""
    db.query(RefreshToken).filter(RefreshToken.token_hash == _hash_token(raw), RefreshToken.revoked_at.is_(None)).update(
        {RefreshToken.revoked_at: _utcnow()})


def rotate_refresh_token(db: Session, raw: str) -> tuple[User, str]:
    """Validate a refresh token, revoke it and issue a new one (rotation). Returns (user, new_raw_token)."""
    now = _utcnow()
    row = db.query(RefreshToken).filter(RefreshToken.token_hash == _hash_token(raw)).first()
    if row is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid refresh token")
    if row.revoked_at is not None:
        if row.rotated_at is not None and (now - row.rotated_at).total_seconds() <= ROTATION_GRACE_SECONDS:
            # Just rotated (e.g. two tabs refreshing at once): not an attack. 409 tells the client
            # that a new token is being delivered to another tab, so it should wait instead of signing out.
            raise HTTPException(status.HTTP_409_CONFLICT, "Refresh token was just rotated")
        revoke_all_refresh_tokens(db, row.user_id)  # reuse of an old token: assume theft
        db.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Refresh token already used or revoked")
    if row.expires_at <= now:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Refresh token expired")
    user = db.get(User, row.user_id)
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User not found")
    if not user.is_active:
        revoke_all_refresh_tokens(db, user.id)
        db.commit()
        raise HTTPException(status.HTTP_403_FORBIDDEN, "This account has been deactivated.")
    row.revoked_at = now
    row.rotated_at = now
    new_raw = issue_refresh_token(db, user)
    db.commit()
    return user, new_raw


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    if creds is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    try:
        payload = jwt.decode(creds.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User not found")
    if not user.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "This account has been deactivated.")
    return user


def optional_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User | None:
    if creds is None:
        return None
    try:
        return get_current_user(creds, db)
    except HTTPException:
        return None


def require_employee(user: User = Depends(get_current_user)) -> User:
    if user.role not in ("employee", "admin"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Employees only")
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admins only")
    return user


def require_customer(user: User = Depends(get_current_user)) -> User:
    if user.role != "customer":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Customers only")
    return user
