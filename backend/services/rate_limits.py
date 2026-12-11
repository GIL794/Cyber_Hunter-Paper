"""Application request quotas shared across instances when MongoDB is selected."""
import asyncio
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from hashlib import sha256
from time import time
from urllib.parse import urlsplit

from fastapi import Depends, HTTPException, Request
from pymongo.errors import DuplicateKeyError, PyMongoError

from backend.auth.utils import get_current_active_user
from backend.config import settings
from backend.database import get_db


class MemoryQuota:
    def __init__(self):
        self.buckets: dict[str, tuple[int, int]] = {}

    async def consume(self, key: str, limit: int, expires: int, now: int) -> bool:
        current, _ = self.buckets.get(key, (0, expires))
        if current >= limit:
            return False
        if len(self.buckets) >= settings.RATE_LIMIT_MEMORY_BUCKETS and key not in self.buckets:
            self.buckets = {k: v for k, v in self.buckets.items() if v[1] > now}
            if len(self.buckets) >= settings.RATE_LIMIT_MEMORY_BUCKETS:
                return False
        self.buckets[key] = (current + 1, expires)
        return True


class MongoQuota:
    def __init__(self, db):
        self.collection = db.rate_limits

    async def consume(self, key: str, limit: int, expires: int, _now: int) -> bool:
        try:
            await self.collection.update_one(
                {"_id": key, "count": {"$lt": limit}},
                {"$inc": {"count": 1}, "$setOnInsert": {
                    "expires_at": datetime.fromtimestamp(expires, tz=timezone.utc),
                }},
                upsert=True,
            )
            return True
        except DuplicateKeyError:
            # Concurrent creation can also collide before reaching the quota.
            result = await self.collection.update_one(
                {"_id": key, "count": {"$lt": limit}}, {"$inc": {"count": 1}},
            )
            return result.modified_count == 1


_memory = MemoryQuota()


def throttled(message: str, retry: int) -> HTTPException:
    return HTTPException(status_code=429, detail=message, headers={"Retry-After": str(retry)})


async def consume(db, scope: str, identity: str, limit: int, seconds: int, *, now: int | None = None):
    now = int(time()) if now is None else now
    expires = (now // seconds + 1) * seconds
    identifier = sha256(identity.encode()).hexdigest()
    key = f"{scope}:{identifier}:{expires}"
    backend = _memory if settings.RATE_LIMIT_BACKEND == "memory" else MongoQuota(db)
    try:
        permitted = await backend.consume(key, limit, expires, now)
    except PyMongoError:
        raise throttled("Request quota is temporarily unavailable.", 30) from None
    if not permitted:
        raise throttled(f"{scope} request limit reached.", expires - now)


def address(request: Request) -> str:
    return request.client.host if request.client else "unknown"


LOOPBACK_HOSTS = {"localhost", "127.0.0.1", "::1"}


def auth_ip_limit(request: Request, action: str) -> int:
    override = settings.LOCAL_LOAD_TEST_REGISTER_IP_LIMIT
    if (
        action == "Registration"
        and override is not None
        and settings.ENVIRONMENT == "development"
        and settings.MONGODB_DB_NAME.startswith("cyber_hunter_load_test_")
        and address(request) in LOOPBACK_HOSTS
        and request.url.hostname in LOOPBACK_HOSTS
        and not any(name in request.headers for name in ("forwarded", "x-forwarded-for", "x-forwarded-host"))
    ):
        database = urlsplit(settings.MONGODB_URL)
        if database.scheme == "mongodb" and database.hostname in LOOPBACK_HOSTS:
            return override
    return settings.AUTH_IP_LIMIT


async def check_auth_quota(db, request: Request, action: str, identifier: str):
    limit = settings.AUTH_LOGIN_ACCOUNT_LIMIT if action == "Login" else settings.AUTH_REGISTER_ACCOUNT_LIMIT
    await consume(db, f"{action} IP", address(request), auth_ip_limit(request, action), 60)
    await consume(db, f"{action} account", identifier.casefold(), limit, 60)


async def check_ai_quota(request: Request, db=Depends(get_db), user=Depends(get_current_active_user)):
    await consume(db, "AI IP", address(request), settings.AI_IP_LIMIT, 60)
    await consume(db, "AI account", user["id"], settings.AI_ACCOUNT_LIMIT, 60)
    await consume(db, "AI daily account", user["id"], settings.AI_DAILY_ACCOUNT_LIMIT, 86400)
    await consume(db, "AI daily global", "all", settings.AI_DAILY_GLOBAL_LIMIT, 86400)


_ai_workers = asyncio.Semaphore(settings.AI_CONCURRENT_REQUESTS)
_ai_admitted = 0


@asynccontextmanager
async def bounded_ai_call():
    global _ai_admitted
    if _ai_admitted >= settings.AI_CONCURRENT_REQUESTS + settings.AI_WAITING_REQUESTS:
        raise throttled("The AI request queue is full.", 5)
    _ai_admitted += 1
    try:
        async with asyncio.timeout(settings.AI_REQUEST_TIMEOUT_SECONDS):
            async with _ai_workers:
                yield
    except TimeoutError:
        raise HTTPException(status_code=504, detail="AI request timed out") from None
    finally:
        _ai_admitted -= 1
