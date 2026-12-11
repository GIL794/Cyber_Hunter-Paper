"""MongoDB-backed refresh families and session cookie handling."""
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import re
import secrets

from fastapi import HTTPException, Request, Response

from backend.auth.utils import create_access_token
from backend.config import settings

OAUTH2_BEARER_SCHEME = "bearer"
COOKIE = "refresh_token"
COOKIE_PATH = "/api/auth"
REFRESH_LIFETIME = timedelta(days=7)
LOCAL_ORIGIN = re.compile(r"https?://(?:localhost|127\.0\.0\.1)(?::\d+)?$")


def require_auth_origin(request: Request, *, required: bool = True) -> None:
    origin = request.headers.get("origin")
    if not origin and not required:
        return
    if origin and (
        origin in settings.ALLOWED_ORIGINS
        or (settings.ENVIRONMENT == "development" and LOCAL_ORIGIN.fullmatch(origin))
    ):
        return
    raise HTTPException(status_code=403, detail="Untrusted authentication origin")


def _sign(payload: str, key: str) -> str:
    return hmac.new(
        key.encode(), f"refresh:{payload}".encode(), hashlib.sha256,
    ).hexdigest()


def _new_refresh(session_id: str) -> str:
    payload = f"{session_id}.{secrets.token_urlsafe(32)}"
    return f"{payload}.{_sign(payload, settings.SECRET_KEY)}"


def _family(token: str) -> str | None:
    if len(token) > 256:
        return None
    session_id, separator, remainder = token.partition(".")
    secret, delimiter, signature = remainder.partition(".")
    if not separator or not delimiter or not session_id or not secret:
        return None
    if not re.fullmatch(r"[a-f0-9]{64}", signature):
        return None
    if not any(
        hmac.compare_digest(_sign(f"{session_id}.{secret}", key), signature)
        for key in (settings.SECRET_KEY, *settings.SECRET_KEY_PREVIOUS)
    ):
        return None
    return session_id


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _cookie(response: Response, token: str) -> None:
    response.set_cookie(
        COOKIE, token, max_age=int(REFRESH_LIFETIME.total_seconds()), path=COOKIE_PATH,
        httponly=True, secure=settings.ENVIRONMENT != "development", samesite="strict",
    )


def clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(
        COOKIE, path=COOKIE_PATH, httponly=True,
        secure=settings.ENVIRONMENT != "development", samesite="strict",
    )


def _access(session: dict) -> dict:
    return {
        "access_token": create_access_token({
            "sub": session["username"],
            "user_id": session["user_id"],
            "sid": session["_id"],
        }),
        "token_type": OAUTH2_BEARER_SCHEME,
        "user_id": session["user_id"],
    }


async def start_session(db, response: Response, user_id: str, username: str, version: int = 0) -> dict:
    session_id = secrets.token_urlsafe(24)
    token = _new_refresh(session_id)
    session = {
        "_id": session_id, "user_id": user_id, "username": username,
        "version": version, "refresh_hash": _digest(token),
        "expires_at": datetime.now(timezone.utc) + REFRESH_LIFETIME, "revoked": False,
    }
    await db.auth_sessions.insert_one(session)
    _cookie(response, token)
    return _access(session)


async def rotate_session(db, request: Request, response: Response) -> dict | None:
    token = request.cookies.get(COOKIE, "")
    session_id = _family(token)
    if session_id is None:
        return None

    replacement = _new_refresh(session_id)
    active = {"_id": session_id, "revoked": False, "expires_at": {"$gt": datetime.now(timezone.utc)}}
    session = await db.auth_sessions.find_one_and_update(
        {**active, "refresh_hash": _digest(token)},
        {"$set": {"refresh_hash": _digest(replacement)}},
    )
    if session is None:
        # A correctly signed token for this family which is no longer current was replayed.
        await db.auth_sessions.update_one(active, {"$set": {"revoked": True}})
        return None

    from bson import ObjectId

    user = await db.users.find_one({"_id": ObjectId(session["user_id"])})
    if not user or not user.get("is_active", True) or user.get("session_version", 0) != session["version"]:
        await db.auth_sessions.update_one(active, {"$set": {"revoked": True}})
        return None

    _cookie(response, replacement)
    return _access(session)


async def revoke_cookie_session(db, request: Request) -> None:
    session_id = _family(request.cookies.get(COOKIE, ""))
    if session_id:
        await db.auth_sessions.update_one({"_id": session_id}, {"$set": {"revoked": True}})
