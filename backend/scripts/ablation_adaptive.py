"""Ablation of the stability rules in AdaptiveLearningEngine, on synthetic learners.
Run from the repository root:  python -m backend.scripts.ablation_adaptive
Uses the in-memory fake database from the test suite. No network, no real data.
The learner makes one attempt per step, drawn at the current success rate, and the engine is evaluated after every attempt on the last 12 attempts (its default window).
"""

import asyncio
import random
from datetime import datetime, UTC, timedelta
import backend.services.adaptive_learning as al
from backend.tests.test_adaptive_learning_alignment import _FakeDB
from backend.services.adaptive_learning import AdaptiveLearningEngine
from backend.utils.helpers import calculate_companion_level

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
    "no_adaptive_difficulty": dict(cd=8, guard=True),
    "no_ai_hints": dict(cd=8, guard=True),
    "no_rpg_layer": dict(cd=8, guard=True),
}


async def run(cfg, skill_fn, learners, evals, spacing_h, seed):
    # Fixed seeds make the simulation reproducible.
    rng = random.Random(seed)  # nosec B311
    res = []
    correct = tutor_replies = companion_xp = companion_level = 0
    for k in range(learners):
        uid = f"u{k}"
        db = _FakeDB([])
        recs = []
        hist = []
        learner_xp = 0
        e = AdaptiveLearningEngine(db)
        e.cooldown_hours = CONFIGS[cfg]["cd"]
        al.variant_thresholds = _orig if CONFIGS[cfg]["guard"] else _no_guard
        for t in range(evals):
            hist.append(rng.random() < skill_fn(t))
            db.xapi_statements.docs = docs(uid, hist)
            correct += hist[-1]
            recommendation = "maintain"
            if cfg != "no_adaptive_difficulty":
                result = await e.get_difficulty_recommendation_with_rationale(uid, "s")
                recommendation = result["recommendation"]
            recs.append(recommendation)
            if cfg != "no_ai_hints" and await e.get_hint_level(uid, "s", 1) != "low":
                tutor_replies += 1
                if cfg != "no_rpg_layer":
                    learner_xp += 5
            st = db.adaptive_recommendations.store.get((uid, "s"))
            if st:
                st["last_changed_at"] = datetime.now(UTC) - timedelta(hours=spacing_h)
        res.append(recs)
        companion_xp += learner_xp
        if cfg != "no_rpg_layer":
            companion_level += calculate_companion_level(learner_xp)
    al.variant_thresholds = _orig
    return res, (
        f"correct {correct}/{learners * evals}  "
        f"simulated tutor replies {tutor_replies}  companion XP {companion_xp}  "
        f"mean companion level {companion_level / learners:.2f}"
    )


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
    print(
        "Attempt outcomes follow the fixed success schedules. Difficulty, hints, "
        "and RPG rewards do not change those outcomes. Non-low hint recommendations "
        "count as simulated tutor replies, with 5 companion XP per reply when RPG is enabled. "
        "No LLM, learner response to hints, or actual game rewards are simulated."
    )
    for spacing in (0, 9):
        print(f"\n== evaluations {spacing} h apart ==", flush=True)
        for name, fn in SC.items():
            print(f"-- {name}")
            for cfg in CONFIGS:
                recommendations, metrics = await run(cfg, fn, L, E, spacing, 42)
                c, r = stats(recommendations)
                print(f"  {cfg:22s} changes {c:5.2f}  reversals {r:5.2f}  {metrics}")
        print(
            "-- step change (p=0.30 for 20 evals then 0.95): share reaching 'increase' after the step, mean evaluations to get there"
        )
        for cfg in CONFIGS:
            recommendations, metrics = await run(
                cfg, lambda t: 0.30 if t < 20 else 0.95, L, E, spacing, 42
            )
            s, m = lag(recommendations, 20)
            print(
                f"  {cfg:22s} reached {s * 100:5.1f}%  mean lag {('%.1f' % m) if m is not None else 'n/a'}  {metrics}"
            )


if __name__ == "__main__":
    asyncio.run(main())
