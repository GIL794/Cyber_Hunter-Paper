import asyncio
import random
import collections
from datetime import datetime, UTC, timedelta
from backend.tests.test_adaptive_learning_alignment import _FakeDB
from backend.services.adaptive_learning import AdaptiveLearningEngine


def docs(uid, ps, rng, n=8, hints=0):
    now = datetime.now(UTC)
    out = []
    for i in range(n):
        ok = rng.random() < ps
        out.append(
            {
                "timestamp": now - timedelta(minutes=i),
                "actor": {"account": {"name": uid}},
                "object": {"id": "scenarios/s/chapter/1"},
                "verb": {"display": {"en-US": "answered"}},
                "result": {"success": ok, "score": {"scaled": (0.9 if ok else 0.2)}},
            }
        )
    return out


def expected(p):
    return "increase" if p >= 0.85 else ("decrease" if p <= 0.40 else "maintain")


# Fixed seeds make the simulation reproducible.
rng = random.Random(42)  # nosec B311
N = 100
profiles = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.85, 0.9, 0.95]
conf = collections.Counter()
tot = 0
ok = 0
per = {}
for p in profiles:
    c = 0
    for k in range(N):
        uid = f"u{p}-{k}"
        e = AdaptiveLearningEngine(_FakeDB(docs(uid, p, rng)))
        r = asyncio.run(e.get_difficulty_recommendation_with_rationale(uid, "s"))[
            "recommendation"
        ]
        conf[(expected(p), r)] += 1
        c += r == expected(p)
    per[p] = c / N
    ok += c
    tot += N
print("total", tot, "agree", ok / tot)
print("per-profile", per)
print({f"{a}->{b}": v for (a, b), v in sorted(conf.items())})
# in-band only (between 0.40 and 0.85 exclusive)
mid = [p for p in profiles if 0.4 < p < 0.85]
print("mid-band agree", sum(per[p] for p in mid) / len(mid))
# oscillation: 40 successive evaluations with performance flipping every 5 evals, no time passing
flips = 0
evals = 0
for k in range(50):
    uid = f"o{k}"
    db = _FakeDB([])
    e = AdaptiveLearningEngine(db)
    last = None
    for t in range(40):
        p = 0.95 if (t // 5) % 2 == 0 else 0.1
        db.xapi_statements.docs = docs(uid, p, rng)
        r = asyncio.run(e.get_difficulty_recommendation_with_rationale(uid, "s"))[
            "recommendation"
        ]
        if last and r != last and "maintain" not in (r, last):
            flips += 1
        evals += 1
        last = r
print("evals", evals, "direct increase<->decrease flips", flips)
