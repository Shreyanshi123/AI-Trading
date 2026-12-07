"""
Authentication primitives: bcrypt password hashing + JWT access tokens.
"""
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import settings

_ALGORITHM = "HS256"

if settings.JWT_SECRET:
    _SECRET = settings.JWT_SECRET
else:
    _SECRET = secrets.token_urlsafe(64)
    print(
        "    [Auth WARNING] JWT_SECRET not set in .env - using a random per-boot secret. "
        "Users will be logged out whenever the server restarts."
    )


# --- Password hashing -------------------------------------------------------

def hash_password(password: str) -> str:
    # bcrypt only uses the first 72 bytes; pre-hash long passwords so they aren't silently truncated.
    pw = password.encode("utf-8")
    if len(pw) > 72:
        pw = hashlib.sha256(pw).hexdigest().encode("ascii")
    return bcrypt.hashpw(pw, bcrypt.gensalt(rounds=12)).decode("utf-8")


def verify_password(password: str, stored_hash: str) -> bool:
    pw = password.encode("utf-8")
    if len(pw) > 72:
        pw = hashlib.sha256(pw).hexdigest().encode("ascii")
    try:
        return bcrypt.checkpw(pw, stored_hash.encode("utf-8"))
    except ValueError:
        return False


def is_legacy_sha256(stored_hash: str) -> bool:
    """Accounts created before this upgrade stored an unsalted SHA-256 hex digest."""
    return len(stored_hash) == 64 and all(c in "0123456789abcdef" for c in stored_hash)


def verify_legacy_sha256(password: str, stored_hash: str) -> bool:
    candidate = hashlib.sha256(password.encode("utf-8")).hexdigest()
    return hmac.compare_digest(candidate, stored_hash)


# --- JWT ---------------------------------------------------------------------

def create_access_token(user_id: int, username: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "username": username,
        "iat": now,
        "exp": now + timedelta(minutes=settings.JWT_EXPIRE_MINUTES),
    }
    return jwt.encode(payload, _SECRET, algorithm=_ALGORITHM)


def decode_access_token(token: str) -> dict:
    try:
        return jwt.decode(token, _SECRET, algorithms=[_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired. Please log in again.")
    except jwt.InvalidTokenError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid authentication token.")


_bearer = HTTPBearer(auto_error=False)


def get_current_user(creds: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> dict:
    """FastAPI dependency: returns {'id': int, 'username': str} or raises 401."""
    if creds is None or creds.scheme.lower() != "bearer":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated.")
    payload = decode_access_token(creds.credentials)
    return {"id": int(payload["sub"]), "username": payload.get("username", "")}

