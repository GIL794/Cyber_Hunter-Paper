"""Local load test of the Cyber_Hunter backend (no AI endpoints, no real data).
Start the API first (scratch database!):  uvicorn backend.app:app --port 8011
Then:  python backend/scripts/load_test.py http://127.0.0.1:8011 10 50
For each concurrency level N: N simulated learners register, then each uses its issued access token for 10 rounds of
GET /api/scenarios/ and GET /api/users/me. Reports latency percentiles and error counts.
Registration is timed separately. The login quota and login path are not exercised.
"""

import asyncio
from collections import Counter
import secrets
import sys
import time
import uuid
from urllib.parse import urlsplit
import httpx


def pct(v, q):
    v = sorted(v)
    return v[min(len(v) - 1, int(q * len(v)))] if v else float("nan")


async def learner(client, base, lat_setup, lat_read, errors, totals):
    password = f"Aa1!{secrets.token_urlsafe(18)}"
    username = f"lt_{uuid.uuid4().hex[:12]}"
    started = time.perf_counter()
    try:
        response = await client.post(
            f"{base}/api/auth/register",
            json={"username": username, "email": f"{username}@example.com", "password": password},
        )
    except httpx.HTTPError as exc:
        errors.append(("register", type(exc).__name__))
        return
    finally:
        lat_setup.append(time.perf_counter() - started)

    if response.status_code not in (200, 201):
        errors.append(("register", response.status_code))
        return
    totals["registered"] += 1
    try:
        token = response.json()["access_token"]
        if not isinstance(token, str) or not token:
            raise ValueError("Missing access token")
    except (ValueError, KeyError, TypeError):
        errors.append(("register", "invalid_access_token"))
        return

    headers = {"Authorization": f"Bearer {token}"}
    completed = True
    for _ in range(10):
        for path in ("/api/scenarios/", "/api/users/me"):
            started = time.perf_counter()
            try:
                response = await client.get(base + path, headers=headers)
            except httpx.HTTPError as exc:
                errors.append((path, type(exc).__name__))
                completed = False
                continue
            if response.status_code == 200:
                lat_read.append(time.perf_counter() - started)
            else:
                errors.append((path, response.status_code))
                completed = False
    totals["completed"] += completed


async def main(base, levels):
    if urlsplit(base).hostname not in {"localhost", "127.0.0.1", "::1"}:
        raise ValueError("The load test requires a loopback API")
    failed = False
    for n in levels:
        lat_setup, lat_read, errors = [], [], []
        totals = Counter()
        async with httpx.AsyncClient(
            timeout=60, limits=httpx.Limits(max_connections=n + 5), trust_env=False
        ) as client:
            started = time.perf_counter()
            await asyncio.gather(
                *(learner(client, base, lat_setup, lat_read, errors, totals) for _ in range(n))
            )
            wall = time.perf_counter() - started
        throttled = sum(status == 429 for _, status in errors)
        print(
            f"N={n:4d}  wall {wall:6.1f}s | registered {totals['registered']}/{n}"
            f" | completed {totals['completed']}/{n} | HTTP 429s {throttled}"
            f" (registration {errors.count(('register', 429))})"
            f" | other errors {len(errors) - throttled}"
            f" | registration p50 {pct(lat_setup, 0.5) * 1000:7.0f} ms p95 {pct(lat_setup, 0.95) * 1000:7.0f} ms"
            f" | successful reads {len(lat_read):5d} p50 {pct(lat_read, 0.5) * 1000:6.0f} ms"
            f" p95 {pct(lat_read, 0.95) * 1000:6.0f} ms p99 {pct(lat_read, 0.99) * 1000:6.0f} ms"
            f" | {len(lat_read) / wall:6.1f} reads/s | error breakdown {dict(Counter(errors))}",
            flush=True,
        )
        failed |= totals["completed"] != n
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main(sys.argv[1], [int(x) for x in sys.argv[2:]] or [10, 50])))
