
from datetime import datetime
import logging

from pydantic import BaseModel, Field
from fastapi import APIRouter, Body, HTTPException, Depends
from typing import Dict, Any, List
from bson import ObjectId
from backend.auth.utils import get_current_user
from backend.database import get_db
from backend.services.xapi_service import XAPITracker
from backend.utils.helpers import build_mongo_id_query
from backend.utils.api_contracts import parse_object_id_or_400, raise_unauthorized

router = APIRouter()
logger = logging.getLogger(__name__)
FALLBACK_HITS: Dict[str, int] = {}


def _record_fallback_hit(reason: str) -> None:
    FALLBACK_HITS[reason] = FALLBACK_HITS.get(reason, 0) + 1
    logger.info("analytics_fallback_hit reason=%s count=%s", reason, FALLBACK_HITS[reason])


def _default_dossier_provenance() -> Dict[str, Any]:
    return {
        "decision_style": {"source": "default", "confidence": 0.25, "data_points": 0},
        "tactical_depth": {"source": "default", "confidence": 0.25, "data_points": 0},
        "risk_profile": {"source": "default", "confidence": 0.25, "data_points": 0},
        "perseverance": {"source": "default", "confidence": 0.25, "data_points": 0},
    }


def _cold_start_dossier_from_profile(profile: Dict[str, Any]) -> Dict[str, Any]:
    familiarity = profile.get("familiarity_level") if isinstance(profile, dict) else None
    if familiarity == "advanced":
        return {
            "decision_style": "analytical",
            "tactical_depth": "deep",
            "risk_profile": "balanced",
            "perseverance_rating": "high",
        }
    if familiarity == "intermediate":
        return {
            "decision_style": "balanced",
            "tactical_depth": "medium",
            "risk_profile": "balanced",
            "perseverance_rating": "medium",
        }
    if familiarity == "beginner":
        return {
            "decision_style": "guided",
            "tactical_depth": "shallow",
            "risk_profile": "cautious",
            "perseverance_rating": "medium",
        }
    return {
        "decision_style": "balanced",
        "tactical_depth": "medium",
        "risk_profile": "balanced",
        "perseverance_rating": "medium",
    }


def _cold_start_dossier_provenance(profile: Dict[str, Any]) -> Dict[str, Any]:
    familiarity = profile.get("familiarity_level") if isinstance(profile, dict) else None
    if familiarity in {"beginner", "intermediate", "advanced"}:
        return {
            "decision_style": {"source": "inferred", "confidence": 0.35, "data_points": 1},
            "tactical_depth": {"source": "inferred", "confidence": 0.35, "data_points": 1},
            "risk_profile": {"source": "inferred", "confidence": 0.35, "data_points": 1},
            "perseverance": {"source": "inferred", "confidence": 0.35, "data_points": 1},
        }
    return _default_dossier_provenance()

# --- Step 8b: Post-quiz endpoint for KPI infra ---
class PostQuizPayload(BaseModel):
    score: int = Field(..., ge=0, le=100)
    scenario_id: str
    timestamp: datetime

@router.post("/{user_id}/post-quiz")
async def submit_post_quiz(
    user_id: str,
    payload: PostQuizPayload = Body(...),
    current_user: dict = Depends(get_current_user),
    db = Depends(get_db)
):
    """Store post-quiz result and pre-score for KPI measurement."""
    if user_id == "me":
        user_id = str(current_user.get("id") or "")

    if current_user.get("id") != user_id and current_user.get("role") != "admin":
        raise_unauthorized("Access denied")
    # Get pre-score from user profile
    user_oid = parse_object_id_or_400(user_id, "user_id")
    user = await db.users.find_one({"_id": user_oid})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    profile = user.get("profile", {})
    pre_score = profile.get("initial_assessment_score")
    doc = {
        "user_id": user_id,
        "pre_score": pre_score,
        "post_score": payload.score,
        "scenario_id": payload.scenario_id,
        "timestamp": payload.timestamp,
    }
    await db.quiz_results.insert_one(doc)
    return {"status": "ok", "saved": True, "pre_score": pre_score, "post_score": payload.score}
"""
Analytics API Endpoints
Provides learning analytics data for the dashboard
"""

@router.get("/ticker")
async def get_data_ticker(
    current_user: dict = Depends(get_current_user),
    db = Depends(get_db)
):
    """
    Get the latest events for the current user only (UI Data Ticker).
    """
    user_id = current_user.get("id")
    if not user_id:
        return {"events": []}

    latest_events = await db.xapi_statements.find(
        {"actor.account.name": user_id},
        {"actor.name": 1, "verb.display": 1, "object.definition.name": 1, "timestamp": 1}
    ).sort("timestamp", -1).to_list(length=10)

    ticker_responses = []
    for event in latest_events:
        user = event.get("actor", {}).get("name", "Unknown")
        verb = event.get("verb", {}).get("display", {}).get("en-US", "performed action")
        obj = event.get("object", {}).get("definition", {}).get("name", {}).get("en-US", "scenario")
        ticker_responses.append(f"{user} {verb} {obj}...")

    return {"events": ticker_responses}

@router.get("/{user_id}/{scenario_id}")
async def get_analytics(
    user_id: str,
    scenario_id: str,
    current_user: dict = Depends(get_current_user),
    db = Depends(get_db)
):
    """
    Get comprehensive analytics for a user's performance on a scenario
    """
    
    if user_id == "me":
        user_id = str(current_user.get("id") or "")

    # Verify user can access this data
    if current_user.get("id") != user_id and current_user.get("role") != "admin":
        raise_unauthorized("Access denied")

    user_oid = parse_object_id_or_400(user_id, "user_id")
    user_doc = await db.users.find_one({"_id": user_oid})
    if not user_doc:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Initialize xAPI tracker
    xapi_tracker = XAPITracker(db)
    
    # Get user's xAPI statements
    statements = await db.xapi_statements.find({
        "actor.account.name": user_id,
        "object.id": {"$regex": f"scenarios/{scenario_id}"}
    }).to_list(length=500)
    
    if not statements:
        profile = user_doc.get("profile", {}) if isinstance(user_doc, dict) else {}
        cold_dossier = _cold_start_dossier_from_profile(profile)
        cold_provenance = _cold_start_dossier_provenance(profile)
        _record_fallback_hit(
            "analytics.cold_start_inferred" if profile.get("familiarity_level") else "analytics.no_statements_default"
        )
        return {
            "overall_progress": 0,
            "completion_time": 0,
            "hints_used": 0,
            "bloom_mastery": {
                "remember": 0,
                "understand": 0,
                "apply": 0,
                "analyze": 0,
                "evaluate": 0,
                "create": 0
            },
            "decision_accuracy": 0,
            "score_breakdown": {
                "base_score": 0,
                "time_bonus": 0,
                "hint_penalty": 0,
                "total_score": 0,
                "max_score": 200
            },
            "performance_trend": [],
            "data_state": "insufficient_data",
            "data_points": 1 if profile.get("familiarity_level") else 0,
            "dossier_provenance": cold_provenance,
            "cyber_detective_dossier": cold_dossier,
            "recommendation_trace": {
                "reason_codes": ["cold_start_prior"] if profile.get("familiarity_level") else ["default_fallback"],
                "confidence": 0.35 if profile.get("familiarity_level") else 0.25,
                "supporting_metrics": {},
                "data_point_provenance": ["onboarding_profile"] if profile.get("familiarity_level") else ["default"],
                "policy_variant": "weighted_hysteresis_v1",
            },
        }
    
    # Calculate metrics
    analytics = await _calculate_analytics(statements, xapi_tracker, scenario_id)
    
    intro_activity_filter = f"scenarios/{scenario_id}/intro"
    total_started = await db.xapi_statements.count_documents(
        {
            "object.id": {"$regex": intro_activity_filter},
            "verb.display.en-US": "experienced",
        }
    )
    total_completed = await db.xapi_statements.count_documents(
        {
            "object.id": {"$regex": intro_activity_filter},
            "verb.display.en-US": "completed",
        }
    )
    total_skipped = await db.xapi_statements.count_documents(
        {
            "object.id": {"$regex": intro_activity_filter},
            "verb.display.en-US": "skipped",
        }
    )
    # Average intro completion time (seconds): per-user duration from experienced -> completed
    intro_durations_agg = await db.xapi_statements.aggregate([
        {
            "$match": {
                "object.id": {"$regex": intro_activity_filter},
                "verb.display.en-US": {"$in": ["experienced", "completed"]},
            }
        },
        {
            "$group": {
                "_id": "$actor.account.name",
                "events": {"$push": {"v": "$verb.display.en-US", "t": "$timestamp"}}
            }
        }
    ]).to_list(length=None)
    durations_seconds: List[float] = []
    for doc in intro_durations_agg:
        events = doc.get("events") or []
        starts = []
        ends = []
        for e in events:
            t = e.get("t")
            if not t:
                continue
            if isinstance(t, str):
                t = datetime.fromisoformat(t.replace("Z", "+00:00"))
            if e.get("v") == "experienced":
                starts.append(t)
            elif e.get("v") == "completed":
                ends.append(t)
        if starts and ends:
            start_ts = min(starts)
            end_ts = max(ends)
            durations_seconds.append(max(0, (end_ts - start_ts).total_seconds()))
    avg_duration_seconds = round(sum(durations_seconds) / len(durations_seconds), 1) if durations_seconds else 0.0

    intro_totals = {
        "started": total_started,
        "completed": total_completed,
        "skipped": total_skipped,
        "completion_rate": (total_completed / total_started) if total_started else 0.0,
        "skip_rate": (total_skipped / total_started) if total_started else 0.0,
        "avg_duration_seconds": avg_duration_seconds,
    }

    intro_skill_stats: List[Dict[str, Any]] = []
    skill_cursor = db.intro_skill_checks.aggregate(
        [
            {"$match": {"scenario_id": scenario_id}},
            {
                "$group": {
                    "_id": {
                        "skill_name": "$skill_name",
                        "skill_id": "$skill_id",
                        "skill_category": "$skill_category",
                    },
                    "attempts": {"$sum": 1},
                    "successes": {
                        "$sum": {
                            "$cond": [{"$eq": ["$success", True]}, 1, 0]
                        }
                    },
                    "avg_difficulty": {"$avg": "$difficulty"},
                    "avg_roll_total": {"$avg": "$roll_total"},
                    "avg_xp": {"$avg": "$xp_awarded"},
                    "users": {"$addToSet": "$user_id"},
                }
            },
        ]
    )

    skill_rows: List[Dict[str, Any]] = []
    all_user_ids: set[ObjectId] = set()
    async for row in skill_cursor:
        skill_rows.append(row)
        for user_id in row.get("users", []) or []:
            try:
                all_user_ids.add(user_id if isinstance(user_id, ObjectId) else ObjectId(user_id))
            except Exception as exc:
                logger.debug("Skipping invalid user_id in intro_skill_checks: %s", exc)
                continue

    progress_docs = await db.user_progress.find(
        {
            "user_id": {"$in": list(all_user_ids)} if all_user_ids else {"$in": []},
            "scenario_id": scenario_id,
            "status": "completed",
        },
        {"user_id": 1, "scoring.final_score": 1},
    ).to_list(length=None) if all_user_ids else []

    scores_by_user: Dict[str, List[float]] = {}
    for progress_doc in progress_docs:
        progress_user_id = str(progress_doc.get("user_id"))
        final_score = progress_doc.get("scoring", {}).get("final_score", 0)
        if isinstance(final_score, (int, float)):
            scores_by_user.setdefault(progress_user_id, []).append(float(final_score))

    for row in skill_rows:
        group = row.get("_id") or {}
        user_ids = row.get("users", [])
        scores: List[float] = []
        for user_id in user_ids:
            scores.extend(scores_by_user.get(str(user_id), []))
        avg_final_score = sum(scores) / len(scores) if scores else 0.0
        intro_skill_stats.append(
            {
                "skill_name": group.get("skill_name"),
                "skill_id": group.get("skill_id"),
                "skill_category": group.get("skill_category"),
                "attempts": row.get("attempts", 0),
                "success_rate": (row.get("successes", 0) / row.get("attempts", 1))
                if row.get("attempts", 0)
                else 0.0,
                "avg_difficulty": row.get("avg_difficulty", 0.0),
                "avg_roll_total": row.get("avg_roll_total", 0.0),
                "avg_xp": row.get("avg_xp", 0.0),
                "avg_final_score": avg_final_score,
            }
        )
    
    analytics["intro_global"] = {
        "totals": intro_totals,
        "skills": intro_skill_stats,
    }
    
    return analytics

async def _calculate_analytics(statements: List[Dict], xapi_tracker: XAPITracker, scenario_id: str) -> Dict[str, Any]:
    """Calculate comprehensive analytics from xAPI statements"""
    db = xapi_tracker.db
    # Get total chapters for progress calculation
    scenario = await db.scenarios.find_one(build_mongo_id_query(scenario_id))
    scenario_chapters = scenario.get("story", {}).get("chapters", []) if scenario else []
    total_chapters = len(scenario_chapters) if scenario_chapters else 5
    
    # Initialize metrics
    completed_chapters = set()
    hints_used = 0
    decision_scores = []
    chapter_performance = []
    base_url = xapi_tracker.base_url
    
    start_time = None
    end_time = None

    # Intro metrics
    intro_started = False
    intro_completed = False
    intro_skipped = False
    intro_start_time = None
    intro_end_time = None
    intro_choices = []
    
    # Process each statement
    for statement in statements:
        verb = statement.get('verb', {}).get('display', {}).get('en-US', '')
        timestamp = statement.get('timestamp')
        object_id = statement.get('object', {}).get('id', '')
        
        # Check if this is an intro statement
        is_intro = f"scenarios/{scenario_id}/intro" in object_id

        if is_intro:
            if verb == 'experienced': # Start
                intro_started = True
                if not intro_start_time or (timestamp and timestamp < intro_start_time):
                    intro_start_time = timestamp
            elif verb == 'completed': # Complete
                intro_completed = True
                if not intro_end_time or (timestamp and timestamp > intro_end_time):
                    intro_end_time = timestamp
            elif verb == 'skipped': # Skip
                intro_skipped = True
                if not intro_end_time or (timestamp and timestamp > intro_end_time):
                    intro_end_time = timestamp
            elif verb == 'answered': # Choice
                intro_choices.append(statement.get('result', {}).get('response'))
                # Also update end time as choices happen during intro
                if not intro_end_time or (timestamp and timestamp > intro_end_time):
                    intro_end_time = timestamp
            continue # Skip normal scenario processing for intro statements
        
        if not start_time or (timestamp and timestamp < start_time):
            start_time = timestamp
        if not end_time or (timestamp and timestamp > end_time):
            end_time = timestamp
        
        # Track answered questions
        if verb == 'answered':
            result = statement.get('result', {})
            context_ext = statement.get('context', {}).get('extensions', {})
            
            chapter = context_ext.get(f"{base_url}/extensions/chapter")
            if chapter is not None:
                completed_chapters.add(chapter)
            
            score = result.get('score', {}).get('raw', 0)
            success = result.get('success', False)
            
            decision_scores.append(score)
            chapter_performance.append({
                'chapter': chapter if chapter is not None else 0,
                'score': score,
                'correct': success
            })
        
        # Track hint requests
        elif verb == 'requested-hint':
            hints_used += 1
    
    # Calculate completion time
    completion_time = 0
    if start_time and end_time:
        if isinstance(start_time, str):
            start_time = datetime.fromisoformat(start_time.replace('Z', '+00:00'))
        if isinstance(end_time, str):
            end_time = datetime.fromisoformat(end_time.replace('Z', '+00:00'))
        completion_time = int((end_time - start_time).total_seconds())
    
    # Calculate overall progress
    overall_progress = int((len(completed_chapters) / total_chapters) * 100)
    
    # Calculate decision accuracy
    correct_decisions = sum(1 for perf in chapter_performance if perf['correct'])
    decision_accuracy = int((correct_decisions / len(chapter_performance) * 100)) if chapter_performance else 0
    
    # Calculate base score
    base_score = sum(decision_scores) if decision_scores else 0
    
    # Calculate time bonus (faster = better, up to 20 points)
    time_bonus = 0
    if completion_time > 0 and completion_time < 900:  # Less than 15 minutes
        time_bonus = 20
    elif completion_time < 1200:  # Less than 20 minutes
        time_bonus = 10
    
    # Calculate hint penalty
    hint_penalty = hints_used * -5
    
    total_score = base_score + time_bonus + hint_penalty
    
    # Get Bloom's mastery from xAPI tracker
    bloom_mastery = await xapi_tracker.get_bloom_mastery(statements[0]['actor']['account']['name'])
    
    # Ensure all Bloom levels are present
    for level in ['remember', 'understand', 'apply', 'analyze', 'evaluate', 'create']:
        if level not in bloom_mastery:
            bloom_mastery[level] = 0.0
    
    # Calculate intro duration
    intro_duration = 0
    if intro_start_time and intro_end_time:
        if isinstance(intro_start_time, str):
            intro_start_time = datetime.fromisoformat(intro_start_time.replace('Z', '+00:00'))
        if isinstance(intro_end_time, str):
            intro_end_time = datetime.fromisoformat(intro_end_time.replace('Z', '+00:00'))
        intro_duration = int((intro_end_time - intro_start_time).total_seconds())

    # Get user personalization for dossier
    user_id = statements[0]['actor']['account']['name']
    user = await db.users.find_one({"_id": ObjectId(user_id)}) if ObjectId.is_valid(user_id) else None
    ai_personalization = user.get("ai_personalization", {}) if user else {}
    pers = ai_personalization.get("engagement_patterns", {}) if isinstance(ai_personalization, dict) else {}
    profile_state = ai_personalization.get("profile_state", {}) if isinstance(ai_personalization, dict) else {}
    profile = user.get("profile", {}) if user else {}
    cold_dossier = _cold_start_dossier_from_profile(profile)
    cold_provenance = _cold_start_dossier_provenance(profile)
    signal_provenance = pers.get("signal_provenance") if isinstance(pers, dict) else None
    if not isinstance(signal_provenance, dict):
        _record_fallback_hit("analytics.missing_signal_provenance")
        signal_provenance = cold_provenance
    data_points = pers.get("data_points", len(chapter_performance)) if isinstance(pers, dict) else len(chapter_performance)
    data_state = pers.get("data_state", "sufficient_data" if chapter_performance else "insufficient_data") if isinstance(pers, dict) else ("sufficient_data" if chapter_performance else "insufficient_data")
    recommendation_trace = {
        "reason_codes": (
            (ai_personalization.get("last_recommendation", {}) or {}).get("reason_codes")
            if isinstance(ai_personalization, dict)
            else []
        )
        or pers.get("reason_codes", []),
        "confidence": (
            (ai_personalization.get("last_recommendation", {}) or {}).get("confidence")
            if isinstance(ai_personalization, dict)
            else None
        )
        or profile_state.get("confidence")
        or pers.get("confidence", 0.25),
        "supporting_metrics": (
            (ai_personalization.get("last_recommendation", {}) or {}).get("supporting_metrics")
            if isinstance(ai_personalization, dict)
            else {}
        )
        or pers.get("supporting_metrics", {}),
        "data_point_provenance": pers.get("data_point_provenance", ["default"]),
        "policy_variant": "weighted_hysteresis_v1",
        "assigned_policy_variant": (ai_personalization.get("policy_variant") if isinstance(ai_personalization, dict) else None) or "unassigned",
    }

    return {
        "overall_progress": overall_progress,
        "completion_time": completion_time,
        "hints_used": hints_used,
        "bloom_mastery": bloom_mastery,
        "cyber_mindset_profile": bloom_mastery, # Surfacing Bloom as requested
        "decision_accuracy": decision_accuracy,
        "score_breakdown": {
            "base_score": base_score,
            "time_bonus": time_bonus,
            "hint_penalty": hint_penalty,
            "total_score": total_score,
            "max_score": 200
        },
        "performance_trend": sorted(chapter_performance, key=lambda x: x['chapter']),
        "intro_metrics": {
            "started": intro_started,
            "completed": intro_completed,
            "skipped": intro_skipped,
            "duration": intro_duration,
            "choices_count": len(intro_choices)
        },
        "cyber_detective_dossier": {
            "decision_style": pers.get("decision_style", cold_dossier["decision_style"]),
            "tactical_depth": pers.get("tactical_depth", cold_dossier["tactical_depth"]),
            "risk_profile": pers.get("risk_profile", cold_dossier["risk_profile"]),
            "perseverance_rating": pers.get("perseverance", cold_dossier["perseverance_rating"])
        },
        "dossier_provenance": {
            "decision_style": signal_provenance.get("decision_style", {"source": "default", "confidence": 0.25, "data_points": 0}),
            "tactical_depth": signal_provenance.get("tactical_depth", {"source": "default", "confidence": 0.25, "data_points": 0}),
            "risk_profile": signal_provenance.get("risk_profile", {"source": "default", "confidence": 0.25, "data_points": 0}),
            "perseverance": signal_provenance.get("perseverance", {"source": "default", "confidence": 0.25, "data_points": 0}),
        },
        "data_state": data_state,
        "data_points": data_points,
        "recommendation_trace": recommendation_trace,
    }

