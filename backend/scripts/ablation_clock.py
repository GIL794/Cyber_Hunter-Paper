"""Clock-based variant: evaluations are spaced by simulated hours (stored timestamps are shifted back by the spacing after each evaluation). Compare the code before and after the cooldown fix.
Ablation of the stability rules in AdaptiveLearningEngine, on synthetic learners.
Run from the repository root:  python -m backend.scripts.ablation_clock
Uses the in-memory fake database from the test suite. No network, no real data.
The learner makes one attempt per step, drawn at the current success rate, and the engine is evaluated after every attempt on the last 12 attempts (its default window).
"""

import asyncio
import random
from datetime import datetime, UTC, timedelta
import backend.services.adaptive_learning as al
from backend.tests.test_adaptive_learning_alignment import _FakeDB
from backend.services.adaptive_learning import AdaptiveLearningEngine

_orig = al.variant_thresholds


def _no_guard(v):
    t = dict(_orig(v))
    t["hysteresis_increase_guard"] = 0.0
    t["hysteresis_decrease_guard"] = 1.0
    return t


def docs(uid, hist):
    now = datetime.now(UTC)
    out = []
    for i, ok in enumerate(reversed(hist[-12:])):
        out.append(
            {
                "timestamp": now - timedelta(minutes=i),
                "actor": {"account": {"name": uid}},
                "object": {"id": "scenarios/s/chapter/1"},
                "verb": {"display": {"en-US": "answered"}},
                "result": {"success": ok, "score": {"scaled": 0.9 if ok else 0.2}},
            }
        )
    return out


CONFIGS = {
    "full": dict(cd=8, guard=True),
    "no_cooldown": dict(cd=0, guard=True),
    "no_hysteresis": dict(cd=8, guard=False),
    "neither": dict(cd=0, guard=False),
    "fixed": None,
}


async def run(cfg, skill_fn, learners, evals, spacing_h, seed):
    # Fixed seeds make the simulation reproducible.
    rng = random.Random(seed)  # nosec B311
    res = []
    for k in range(learners):
        uid = f"u{k}"
        db = _FakeDB([])
        recs = []
        hist = []
        if CONFIGS[cfg] is None:
            res.append(["maintain"] * evals)
            continue
        e = AdaptiveLearningEngine(db)
        e.cooldown_hours = CONFIGS[cfg]["cd"]
        al.variant_thresholds = _orig if CONFIGS[cfg]["guard"] else _no_guard
        for t in range(evals):
            hist.append(rng.random() < skill_fn(t))
            db.xapi_statements.docs = docs(uid, hist)
            result = await e.get_difficulty_recommendation_with_rationale(uid, "s")
            recs.append(result["recommendation"])
            st = db.adaptive_recommendations.store.get((uid, "s"))
            if (
                st and spacing_h
            ):  # simulated clock: time passes between evaluations; nothing else is overwritten
                for k2 in ("last_changed_at", "last_evaluated_at"):
                    if isinstance(st.get(k2), datetime):
                        st[k2] = st[k2] - timedelta(hours=spacing_h)
        res.append(recs)
    al.variant_thresholds = _orig
    return res


def stats(res):
    n = len(res)
    ch = rev = 0
    for recs in res:
        for a, b in zip(recs, recs[1:]):
            if a != b:
                ch += 1
            if {a, b} == {"increase", "decrease"}:
                rev += 1
    return ch / n, rev / n


def lag(res, step):
    out = []
    for recs in res:
        hit = next(
            (i - step for i, r in enumerate(recs) if i >= step and r == "increase"),
            None,
        )
        out.append(hit)
    ok = [x for x in out if x is not None]
    return len(ok) / len(out), (sum(ok) / len(ok) if ok else None)


SC = {
    "steady in-band (p=0.6)": lambda t: 0.6,
    "oscillating (0.95 for 5 evals, 0.10 for 5)": lambda t: (
        0.95 if (t // 5) % 2 == 0 else 0.10
    ),
}
L, E = 50, 40


async def main():
    print(
        f"learners={L} evaluations={E} seed=42  (changes and direct increase<->decrease reversals, per learner per {E} evaluations; 'attempts' = evaluations)",
        flush=True,
    )
    for spacing in (1, 3):
        print(f"\n== evaluations {spacing} h apart ==", flush=True)
        for name, fn in SC.items():
            print(f"-- {name}")
            for cfg in CONFIGS:
                c, r = stats(await run(cfg, fn, L, E, spacing, 42))
                print(f"  {cfg:14s} changes {c:5.2f}  reversals {r:5.2f}")
        print(
            "-- step change (p=0.30 for 20 evals then 0.95): share reaching 'increase' after the step, mean evaluations to get there"
        )
        for cfg in CONFIGS:
            s, m = lag(
                await run(cfg, lambda t: 0.30 if t < 20 else 0.95, L, E, spacing, 42),
                20,
            )
            print(
                f"  {cfg:14s} reached {s * 100:5.1f}%  mean lag {('%.1f' % m) if m is not None else 'n/a'}"
            )


if __name__ == "__main__":
    asyncio.run(main())
