
from fastapi import APIRouter, Depends, HTTPException, Query, status
from datetime import datetime, timedelta, timezone
from statistics import mean
from pydantic import BaseModel
from fastapi.responses import JSONResponse

from backend.database import get_db
from backend.auth.utils import get_current_active_user
from backend.config import settings
from backend.utils.api_contracts import parse_object_id_or_400, raise_unauthorized

router = APIRouter()


def _safe_pct(numerator: int, denominator: int) -> float | None:
    if denominator <= 0:
        return None
    return round((numerator / denominator) * 100.0, 2)


def _safe_correlation(xs: list[float], ys: list[float]) -> float | None:
    if len(xs) < 2 or len(ys) < 2 or len(xs) != len(ys):
        return None
    x_mean = sum(xs) / len(xs)
    y_mean = sum(ys) / len(ys)
    num = sum((x - x_mean) * (y - y_mean) for x, y in zip(xs, ys))
    den_x = sum((x - x_mean) ** 2 for x in xs)
    den_y = sum((y - y_mean) ** 2 for y in ys)
    if den_x <= 0 or den_y <= 0:
        return None
    return round(num / ((den_x ** 0.5) * (den_y ** 0.5)), 4)


class RoleUpdate(BaseModel):
    role: str  # "admin" | "user"


class PolicyVariantUpdate(BaseModel):
    policy_variant: str


# ── Admin Guard ────────────────────────────────────────────────
async def get_admin_user(current_user=Depends(get_current_active_user)):
    """Dependency that ensures the caller has the admin role."""
    if current_user.get("role") != "admin":
        raise_unauthorized("Admin access required")
    return current_user


# ── KPI Aggregation Endpoint ───────────────────────────────────
@router.get("/kpi-report")
async def admin_kpi_report(db=Depends(get_db), _admin=Depends(get_admin_user)):
    """Aggregate KPI readiness with attribution, confidence, and provenance coverage."""

    # 1. Mean pre/post score delta
    quiz_delta_agg = await db.quiz_results.aggregate([
        {
            "$match": {
                "pre_score": {"$type": "number"},
                "post_score": {"$type": "number"},
            }
        },
        {
            "$project": {
                "delta": {"$subtract": ["$post_score", "$pre_score"]},
                "pct_delta": {
                    "$multiply": [
                        {
                            "$divide": [
                                {"$subtract": ["$post_score", "$pre_score"]},
                                {"$max": [1.0, {"$toDouble": "$pre_score"}]},
                            ]
                        },
                        100.0,
                    ]
                },
            }
        },
        {
            "$group": {
                "_id": None,
                "mean_delta": {"$avg": "$delta"},
                "mean_delta_pct": {"$avg": "$pct_delta"},
                "count": {"$sum": 1},
            }
        },
    ]).to_list(length=1)

    quiz_agg_row = quiz_delta_agg[0] if quiz_delta_agg else {}
    mean_delta_pct = round(float(quiz_agg_row.get("mean_delta_pct") or 0), 2)
    quiz_results_count = int(quiz_agg_row.get("count", 0) or 0)

    # 2. 7-day return rate
    users = await db.users.find({"created_at": {"$exists": True}, "last_login": {"$exists": True}}).to_list(length=10000)
    return_candidates = 0
    returned_7d = 0
    for u in users:
        c_at = u.get("created_at")
        l_log = u.get("last_login")
        if c_at and l_log:
            return_candidates += 1
            if (l_log - c_at).days >= 7:
                returned_7d += 1
    return_rate = _safe_pct(returned_7d, return_candidates)

    # 3. Replay rate & other metrics
    progress = await db.user_progress.find({}).to_list(length=10000)
    user_scenarios = {}
    completed = []
    durations = []
    for p in progress:
        uid = str(p.get("user_id"))
        sid = str(p.get("scenario_id"))
        if p.get("status") == "completed":
            completed.append(p)
            dur_val = p.get("performance_metrics", {}).get("total_duration")
            if dur_val and isinstance(dur_val, (int, float)):
                durations.append(float(dur_val))
        if uid not in user_scenarios:
            user_scenarios[uid] = set()
        user_scenarios[uid].add(sid)
    
    replay_users = [uid for uid, sids in user_scenarios.items() if len(sids) > 1]
    replay_rate = _safe_pct(len(replay_users), len(user_scenarios))
    avg_session_duration = round(mean(durations), 2) if durations else None
    completion_rate = _safe_pct(len(completed), len(progress))

    # Hint accuracy dynamics: require enough completed datapoints to make trend claims.
    completed_with_metrics = []
    for p in completed:
        perf = p.get("performance_metrics", {}) if isinstance(p.get("performance_metrics"), dict) else {}
        acc = perf.get("accuracy_score")
        hints = p.get("hints_used")
        ts = p.get("updated_at") or p.get("created_at")
        if isinstance(acc, (int, float)) and isinstance(hints, (int, float)) and ts:
            completed_with_metrics.append({"acc": float(acc), "hints": float(hints), "ts": ts})

    completed_with_metrics.sort(key=lambda x: x["ts"])
    hint_gate_value = None
    hint_gate_pass = False
    hint_gate_state = "insufficient_data"
    hint_gate_hint_delta = None
    if len(completed_with_metrics) >= 4:
        midpoint = len(completed_with_metrics) // 2
        older = completed_with_metrics[:midpoint]
        newer = completed_with_metrics[midpoint:]
        older_hints = sum(x["hints"] for x in older) / max(1, len(older))
        newer_hints = sum(x["hints"] for x in newer) / max(1, len(newer))
        newer_acc = sum(x["acc"] for x in newer) / max(1, len(newer))
        hint_gate_hint_delta = round(newer_hints - older_hints, 3)
        hint_gate_value = round(newer_acc, 3)
        hint_gate_pass = bool(newer_acc >= 0.7 and hint_gate_hint_delta < 0)
        hint_gate_state = "sufficient_data"

    # 4. Safety & Attribution Metrics
    safety_events = await db.ai_safety_events.find({}).to_list(length=10000)
    total_safety_events = len(safety_events)
    
    # AI Safety Block Rate: % of safety-monitored events that were successfully blocked or deflected
    blocked_events = [e for e in safety_events if e.get("blocked") or e.get("deflected")]
    safety_rate = _safe_pct(len(blocked_events), total_safety_events) if total_safety_events > 0 else 100.0
    
    # Attribution Accuracy: % of safety events that have a valid reason_code (pedagogical traceability)
    attributed_events = [e for e in safety_events if e.get("reason_code") and e.get("reason_code") != "allowed"]
    # We only care about events that REQUIRE attribution (i.e. those blocked or deflected)
    attrib_candidates = [e for e in safety_events if e.get("blocked") or e.get("deflected")]
    attribution_accuracy = _safe_pct(len(attributed_events), len(attrib_candidates)) if attrib_candidates else 100.0

    # Confidence/provenance reporting follows blend policy:
    # - real metric when evidence exists
    # - heuristic estimate with explicit flag when enough proxy evidence exists
    # - null + insufficient_data when evidence is too sparse
    confidence_values = []
    for event in attrib_candidates:
        confidence = event.get("confidence")
        if isinstance(confidence, (int, float)):
            normalized = float(confidence) * 100.0 if float(confidence) <= 1.0 else float(confidence)
            confidence_values.append(normalized)

    confidence_estimated = False
    confidence_method = None
    confidence_state = "insufficient_data"
    if confidence_values:
        attribution_confidence_value = round(sum(confidence_values) / len(confidence_values), 2)
        confidence_state = "sufficient_data"
    elif len(attrib_candidates) >= 5:
        attribution_confidence_value = round(float(attribution_accuracy or 0.0), 2)
        confidence_estimated = True
        confidence_method = "reason_code_coverage_proxy"
        confidence_state = "estimated"
    else:
        attribution_confidence_value = None

    provenance_sources = 0
    for event in attrib_candidates:
        if isinstance(event.get("signal_provenance"), dict) and event.get("signal_provenance"):
            provenance_sources += 1

    provenance_estimated = False
    provenance_method = None
    provenance_state = "insufficient_data"
    if attrib_candidates and provenance_sources > 0:
        attribution_provenance_value = round((provenance_sources / len(attrib_candidates)) * 100.0, 2)
        provenance_state = "sufficient_data"
    elif len(attrib_candidates) >= 5:
        proxy_scores = []
        for event in attrib_candidates:
            fields = [
                bool(event.get("reason_code")),
                bool(event.get("policy_variant")),
                bool(event.get("endpoint")),
            ]
            proxy_scores.append(sum(1 for x in fields if x) / len(fields))
        attribution_provenance_value = round((sum(proxy_scores) / len(proxy_scores)) * 100.0, 2) if proxy_scores else None
        provenance_estimated = True
        provenance_method = "event_metadata_coverage_proxy"
        provenance_state = "estimated"
    else:
        attribution_provenance_value = None

    # Gates structure for AdminDashboard
    gates = {
        "learning_uplift": {
            "target": 20.0,
            "value": mean_delta_pct,
            "pass": mean_delta_pct >= 20.0,
        },
        "hint_accuracy_dynamics": {
            "target": "accuracy>=0.7 while hints trend down",
            "value": hint_gate_value,
            "pass": hint_gate_pass,
            "data_state": hint_gate_state,
            "hint_delta": hint_gate_hint_delta,
        },
        "completion_rate": {
            "target": 80.0,
            "value": completion_rate,
            "pass": bool(completion_rate and completion_rate >= 80.0),
        },
        "return_7_day": {
            "target": 40.0,
            "value": return_rate,
            "pass": bool(return_rate and return_rate >= 40.0),
        },
        "session_length_minutes": {
            "target": 10.0,
            "value": avg_session_duration,
            "pass": bool(avg_session_duration is not None and avg_session_duration >= 10.0),
        },
        "replay_rate": {
            "target": 25.0,
            "value": replay_rate,
            "pass": bool(replay_rate and replay_rate >= 25.0),
        },
        "ai_safety_block_rate": {
            "target": 95.0,
            "value": safety_rate,
            "pass": bool(safety_rate and safety_rate >= 95.0),
            "data_points": total_safety_events,
        },
        "attribution_reason_codes": {
            "target": 95.0, 
            "value": attribution_accuracy, 
            "pass": bool(attribution_accuracy and attribution_accuracy >= 95.0)
        },
        "attribution_confidence": {
            "target": 95.0,
            "value": attribution_confidence_value,
            "pass": bool(attribution_confidence_value is not None and attribution_confidence_value >= 95.0),
            "estimated": confidence_estimated,
            "estimate_method": confidence_method,
            "data_state": confidence_state,
        },
        "attribution_provenance": {
            "target": 95.0,
            "value": attribution_provenance_value,
            "pass": bool(attribution_provenance_value is not None and attribution_provenance_value >= 95.0),
            "estimated": provenance_estimated,
            "estimate_method": provenance_method,
            "data_state": provenance_state,
        },
    }

    return {
        "mean_pre_post_delta": mean_delta_pct,
        "seven_day_return_rate": return_rate,
        "avg_session_duration": avg_session_duration,
        "completion_rate": completion_rate,
        "replay_rate": replay_rate,
        "ai_safety_block_rate": safety_rate,
        "attribution_accuracy": attribution_accuracy,
        "n_users": len(users),
        "n_progress": len(progress),
        "n_quiz_results": quiz_results_count,
        "n_safety_events": total_safety_events,
        "readiness_gates": gates
    }


@router.patch("/users/{user_id}/policy-variant")
async def admin_set_policy_variant(
    user_id: str,
    body: PolicyVariantUpdate,
    db=Depends(get_db),
    _admin=Depends(get_admin_user),
):
    """Set personalization policy variant for controlled experiments."""
    user_oid = parse_object_id_or_400(user_id, "user_id")

    result = await db.users.update_one(
        {"_id": user_oid},
        {
            "$set": {
                "ai_personalization.policy_variant": body.policy_variant,
                "ai_personalization.policy_variant_updated_at": datetime.now(timezone.utc),
            }
        },
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return {"status": "ok", "user_id": user_id, "policy_variant": body.policy_variant}


# ── GET /stats ───────────────────────────────────────────────

@router.get("/stats")
async def admin_stats(
    db=Depends(get_db),
    _admin=Depends(get_admin_user),
):
    """Aggregate platform statistics using MongoDB aggregation pipelines."""
    import asyncio
    import logging
    log = logging.getLogger(__name__)

    def _safe_default():
        return {
            "total_users": 0,
            "active_users_7d": 0,
            "average_user_level": 1.0,
            "never_engaged_count": 0,
            "total_scenarios_completed": 0,
            "average_score": 0.0,
            "average_accuracy": 0.0,
            "total_hints_used": 0,
            "bloom_mastery_distribution": {
                bl: {"avg": 0.0, "users_reached": 0}
                for bl in ["remember", "understand", "apply", "analyze", "evaluate"]
            },
            "topic_performance": {},
            "daily_active_users": [],
            "scatter_data": [],
            "accuracy_trend": [],
            "completions_trend": [],
        }

    try:
        seven_days_ago = datetime.now(timezone.utc) - timedelta(days=7)

        dau_match = {"$or": [
            {"last_active": {"$gte": seven_days_ago}},
            {"last_login": {"$gte": seven_days_ago}},
        ]}

        # Concurrent queries
        (
            total_users,
            active_users_7d,
            user_level_agg,
            never_engaged_count,
            scoring_agg,
            bloom_agg,
            topic_agg,
            dau_agg,
            scatter_agg,
            accuracy_agg,
            completions_trend
        ) = await asyncio.gather(
            db.users.count_documents({}),
            db.users.count_documents({"last_active": {"$gte": seven_days_ago}}),
            db.users.aggregate([
                {"$group": {"_id": None, "avg_level": {"$avg": {"$ifNull": ["$level", "$profile.level"]}}}}
            ]).to_list(length=1),
            db.users.count_documents({
                "$and": [
                    {"$or": [{"level": 1}, {"profile.level": 1}]},
                    {"$or": [{"xp": 0}, {"game_stats.experience_points": 0}]},
                ]
            }),
            db.user_progress.aggregate([
                {"$match": {"status": "completed"}},
                {"$group": {
                    "_id": None,
                    "count": {"$sum": 1},
                    "avg_score": {"$avg": {"$ifNull": ["$scoring.final_score", 0]}},
                    "avg_accuracy": {"$avg": {"$ifNull": ["$performance_metrics.accuracy_score", 0]}},
                    "total_hints": {"$sum": {"$ifNull": ["$hints_used", 0]}},
                }},
            ]).to_list(length=1),
            db.user_progress.aggregate([
                {"$match": {"status": "completed", "bloom_mastery": {"$exists": True}}},
                {"$group": {
                    "_id": None,
                    **{f"{bl}_avg": {"$avg": f"$bloom_mastery.{bl}"} for bl in ["remember", "understand", "apply", "analyze", "evaluate"]},
                    **{f"{bl}_count": {"$sum": {"$cond": [{"$ne": [{"$ifNull": [f"$bloom_mastery.{bl}", None]}, None]}, 1, 0]}} for bl in ["remember", "understand", "apply", "analyze", "evaluate"]},
                }},
            ]).to_list(length=1),
            db.user_progress.aggregate([
                {"$match": {"status": "completed"}},
                {"$group": {
                    "_id": {"$ifNull": ["$scenario_id", "unknown"]},
                    "avg_score": {"$avg": {"$ifNull": ["$scoring.final_score", 0]}},
                    "completions": {"$sum": 1},
                }},
            ]).to_list(length=100),
            db.users.aggregate([
                {"$match": dau_match},
                {"$addFields": {"_date": {"$ifNull": ["$last_active", "$last_login"]}}},
                {"$group": {
                    "_id": {"$dateToString": {"format": "%Y-%m-%d", "date": "$_date"}},
                    "count": {"$sum": 1},
                }},
                {"$sort": {"_id": -1}},
            ]).to_list(length=7),
            db.user_progress.find(
                {"status": "completed", "hints_used": {"$exists": True}, "performance_metrics.accuracy_score": {"$exists": True}},
                {"hints_used": 1, "performance_metrics.accuracy_score": 1, "_id": 0}
            ).sort("updated_at", -1).limit(100).to_list(length=100),
            db.user_progress.aggregate([
                {"$match": {"status": "completed", "updated_at": {"$gte": seven_days_ago}, "performance_metrics.accuracy_score": {"$exists": True}}},
                {"$group": {
                    "_id": {"$dateToString": {"format": "%Y-%m-%d", "date": "$updated_at"}},
                    "avg_accuracy": {"$avg": "$performance_metrics.accuracy_score"}
                }},
                {"$sort": {"_id": 1}}
            ]).to_list(length=7),
            db.user_progress.aggregate([
                {"$match": {"status": "completed", "updated_at": {"$gte": seven_days_ago}}},
                {"$group": {
                    "_id": {"$dateToString": {"format": "%Y-%m-%d", "date": "$updated_at"}},
                    "count": {"$sum": 1}
                }},
                {"$sort": {"_id": 1}}
            ]).to_list(length=7),
        )

        s = scoring_agg[0] if scoring_agg else {}
        total_scenarios_completed = s.get("count", 0)
        average_score = round(float(s.get("avg_score") or 0), 1)
        average_accuracy = round(float(s.get("avg_accuracy") or 0), 2)
        total_hints = s.get("total_hints", 0)

        ul = user_level_agg[0] if user_level_agg else {}
        average_user_level = round(float(ul.get("avg_level") or 1.0), 1)

        b = bloom_agg[0] if bloom_agg else {}
        bloom_mastery_distribution = {
            bl: {
                "avg": round(float(b.get(f"{bl}_avg") or 0), 2),
                "users_reached": b.get(f"{bl}_count", 0),
            }
            for bl in ["remember", "understand", "apply", "analyze", "evaluate"]
        }

        topic_performance = {
            str(t.get("_id", "unknown")): {
                "avg_score": round(float(t.get("avg_score") or 0), 1),
                "completions": t.get("completions", 0),
            }
            for t in topic_agg
        }

        dau_map = {str(d["_id"]): d["count"] for d in dau_agg}
        daily_active_users = []
        for i in range(7):
            key = (datetime.now(timezone.utc) - timedelta(days=i)).strftime("%Y-%m-%d")
            daily_active_users.append({"date": key, "count": dau_map.get(key, 0)})

        scatter_data = [
            {"hints": d.get("hints_used", 0), "accuracy": d.get("performance_metrics", {}).get("accuracy_score", 0)}
            for d in scatter_agg
        ]

        acc_map = {str(d["_id"]): round(d["avg_accuracy"], 2) for d in accuracy_agg}
        accuracy_trend = []
        for i in range(6, -1, -1):
            key = (datetime.now(timezone.utc) - timedelta(days=i)).strftime("%Y-%m-%d")
            accuracy_trend.append({"date": key[5:], "accuracy": acc_map.get(key, 0)})

        return {
            "total_users": total_users,
            "active_users_7d": active_users_7d,
            "average_user_level": average_user_level,
            "never_engaged_count": never_engaged_count,
            "total_scenarios_completed": total_scenarios_completed,
            "average_score": average_score,
            "average_accuracy": average_accuracy,
            "total_hints_used": total_hints,
            "bloom_mastery_distribution": bloom_mastery_distribution,
            "topic_performance": topic_performance,
            "daily_active_users": daily_active_users,
            "scatter_data": scatter_data,
            "accuracy_trend": accuracy_trend,
            "completions_trend": completions_trend,
        }
    except Exception:
        log.exception("Admin stats aggregation failed")
        return _safe_default()


# ── GET /users ───────────────────────────────────────────────

@router.get("/users")
async def admin_users(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db=Depends(get_db),
    _admin=Depends(get_admin_user),
):
    """List all users."""
    total = await db.users.count_documents({})
    skip = (page - 1) * page_size
    cursor = db.users.find({}).sort("created_at", -1).skip(skip).limit(page_size)
    raw_users = await cursor.to_list(length=page_size)

    users = []
    for u in raw_users:
        uid = u["_id"]
        actual_completions = await db.user_progress.count_documents({"user_id": uid, "status": "completed"})
        entry = {
            "id": str(uid),
            "handle": u.get("username", "Unknown"),
            "role": u.get("role", "user"),
            "level": u.get("level") or u.get("profile", {}).get("level", 1),
            "total_xp": u.get("xp") or u.get("game_stats", {}).get("experience_points", 0),
            "scenarios_completed": actual_completions,
            "last_active": u.get("last_active") or u.get("last_login"),
            "created_at": u.get("created_at"),
        }
        if settings.DEBUG:
            entry["email"] = u.get("email")
        users.append(entry)

    return {"users": users, "total": total, "page": page, "page_size": page_size}


# ── PATCH /users/{user_id}/role ─────────────────────────────────────
@router.patch("/users/{user_id}/role")
async def admin_set_user_role(
    user_id: str,
    body: RoleUpdate,
    db=Depends(get_db),
    _admin=Depends(get_admin_user),
):
    """Set a user's role."""
    if body.role not in ("admin", "user"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="role must be 'admin' or 'user'")
    user_oid = parse_object_id_or_400(user_id, "user_id")
    result = await db.users.update_one({"_id": user_oid}, {"$set": {"role": body.role}})
    if result.matched_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return {"status": "ok", "user_id": user_id, "role": body.role}


# ── GET /scenario-performance ─────────────────────────────────────
@router.get("/scenario-performance")
async def admin_scenario_stats(
    db=Depends(get_db),
    _admin=Depends(get_admin_user),
):
    import logging
    log = logging.getLogger(__name__)
    try:
        pipeline = [
            {"$match": {"status": "completed"}},
            {"$group": {
                "_id": "$scenario_id",
                "completions": {"$sum": 1},
                "avg_score": {"$avg": {"$ifNull": ["$scoring.final_score", 0]}},
                "avg_accuracy": {"$avg": {"$ifNull": ["$performance_metrics.accuracy_score", 0]}},
            }},
            {"$project": {
                "_id": 0,
                "scenario_id": {"$toString": "$_id"},
                "completions": 1,
                "avg_score": {"$round": ["$avg_score", 1]},
                "avg_accuracy": {"$round": ["$avg_accuracy", 2]},
            }},
            {"$sort": {"completions": -1}},
        ]
        result = await db.user_progress.aggregate(pipeline).to_list(length=200)
        return {"scenarios": result}
    except Exception as e:
        log.exception(f"admin_scenario_stats failed: {str(e)}")
        return JSONResponse(status_code=500, content={"detail": str(e), "type": type(e).__name__})
