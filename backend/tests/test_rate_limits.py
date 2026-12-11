import asyncio

from fastapi import HTTPException
import pytest
from pymongo import AsyncMongoClient

from backend.config import settings
from backend.services import rate_limits


def test_login_burst_has_retry_after(client, monkeypatch):
    monkeypatch.setattr(rate_limits, 'time', lambda: 120)
    statuses = []
    for _ in range(6):
        response = client.post("/api/auth/login", json={
            "username": "unknown-rate-limit-user", "password": "wrong-password",
        })
        statuses.append(response.status_code)

    assert statuses == [401] * 5 + [429]
    assert int(response.headers["Retry-After"]) > 0



@pytest.mark.asyncio
async def test_memory_quotas_isolate_accounts_and_reset(monkeypatch):
    monkeypatch.setattr(settings, "RATE_LIMIT_BACKEND", "memory")
    monkeypatch.setattr(rate_limits, "_memory", rate_limits.MemoryQuota())
    await rate_limits.consume(None, "AI daily account", "alice", 1, 86400, now=0)
    await rate_limits.consume(None, "AI daily account", "bob", 1, 86400, now=1)
    with pytest.raises(HTTPException) as limited:
        await rate_limits.consume(None, "AI daily account", "alice", 1, 86400, now=2)
    assert limited.value.status_code == 429
    assert limited.value.headers["Retry-After"] == "86398"
    await rate_limits.consume(None, "AI daily account", "alice", 1, 86400, now=86400)


@pytest.mark.asyncio
async def test_mongo_quotas_are_shared_by_independent_instances(_use_test_db):
    async with AsyncMongoClient(settings.MONGODB_URL) as first, AsyncMongoClient(settings.MONGODB_URL) as second:
        a = rate_limits.MongoQuota(first[settings.MONGODB_DB_NAME])
        b = rate_limits.MongoQuota(second[settings.MONGODB_DB_NAME])
        assert await a.consume("test-global-cap", 2, 86400, 0)
        assert await b.consume("test-global-cap", 2, 86400, 1)
        assert not await a.consume("test-global-cap", 2, 86400, 2)
        assert await b.consume("test-next-window", 2, 172800, 86400)


@pytest.mark.asyncio
async def test_ai_queue_is_bounded(monkeypatch):
    monkeypatch.setattr(settings, "AI_CONCURRENT_REQUESTS", 1)
    monkeypatch.setattr(settings, "AI_WAITING_REQUESTS", 1)
    monkeypatch.setattr(rate_limits, "_ai_workers", asyncio.Semaphore(1))
    async def enter():
        async with rate_limits.bounded_ai_call():
            return "admitted"

    async with rate_limits.bounded_ai_call():
        queued = asyncio.create_task(enter())
        await asyncio.sleep(0)
        with pytest.raises(HTTPException) as limited:
            await enter()
        assert limited.value.status_code == 429
    assert await queued == "admitted"
