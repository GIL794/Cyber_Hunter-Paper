"""
User Progress Tracking API
Handles scenario progress, completion, and performance metrics
"""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict
from typing import List, Dict, Optional, Any, cast, Literal
from bson import ObjectId
from datetime import datetime, UTC, timedelta

from backend.database import get_db
from backend.auth.utils import get_current_active_user
from backend.utils.helpers import build_mongo_id_query, calculate_companion_level, serialize_mongo
from backend.utils.sentinel import get_sentinel_tier
from backend.services.xapi_service import XAPITracker, XAPIVerbType, SessionEngagementAnalyzer
from backend.services.adaptive_learning import AdaptiveLearningEngine
from backend.services.adaptive_decisions import AdaptiveDecisionTracker
from backend.services.personalization_staleness import PersonalizationStalenessDetector
from backend.services.learner_state_stability import LearnerStateStabilityAnalyzer
from backend.services.concept_mapping import ConceptMapper

router = APIRouter()


@router.get("/{user_id}")
async def get_user_progress(
    user_id: str,
    current_user: Dict = Depends(get_current_active_user),
    db=Depends(get_db),
):
    """Return progress list for the current user (dashboard Cyber Fitness)."""
    if user_id == "me":
        user_id = current_user["id"]

    if current_user["id"] != user_id and current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Forbidden")
    cursor = db.user_progress.find({"user_id": ObjectId(user_id)})
    items = []
    async for doc in cursor:
        status = doc.get("status", "")
        scenario_id = doc.get("scenario_id") or doc.get("scenario_pk")
        item = {
            "scenario_id": str(scenario_id) if scenario_id else "",
            "status": status,
            "overall_progress": 100 if status == "completed" else doc.get("overall_progress", 0),
            "timestamp": doc.get("updated_at") or doc.get("created_at"),
        }
        items.append(serialize_mongo(item))
    return items


class ScenarioComplete(BaseModel):
    model_config = ConfigDict(extra='allow')
    score: int = 0
    decision_accuracy: float = 0.0
    total_chapters: int = 1
    chapters_completed: Optional[int] = None
    hints_used: int = 0
    total_duration: int = 0
    all_evidence_found: bool = False
    no_hints_used: Optional[bool] = None
    quiz_score: Optional[int] = None
    hard_mode: Optional[bool] = None
    outcome: Optional[str] = None
    total_3d_time: Optional[int] = None


class RecordChoice(BaseModel):
    model_config = ConfigDict(extra='allow')
    choice_text: Optional[str] = None
    points_awarded: int = 0
    is_correct: bool = False
    session_id: Optional[str] = None
    hard_mode: Optional[bool] = None


# ── Type-Safe Response Models ───────────────────────────────────
class ProgressResponse(BaseModel):
    """Standardized response for progress mutations"""
    status: Literal["recorded", "updated", "completed", "success"]
    scenario_id: str
    message: Optional[str] = None

class RecordChoiceResponse(ProgressResponse):
    """Specific response for choice recording"""
    pass

class DecisionResponse(ProgressResponse):
    """Response for decision recording"""
    pass

class CompletionResponse(BaseModel):
    """Comprehensive scenario completion response"""
    message: str
    experience_earned: int
    bonus_xp: int
    loot_earned: List[Dict[str, Any]] = []
    fragments_earned: List[Any] = []
    leveled_up: bool = False
    new_level: Optional[int] = None
    adaptation_summary: Dict[str, Any]

class ProgressUpdateRequest(BaseModel):
    """Type-safe request for progress updates"""
    model_config = ConfigDict(extra='allow')
    pre_quiz_score: Optional[int] = None
    post_quiz_score: Optional[int] = None
    overall_progress: Optional[int] = None
    performance_metrics: Optional[Dict[str, Any]] = None


@router.post("/{user_id}/{scenario_id}/record-choice", response_model=RecordChoiceResponse)
async def record_choice(
    user_id: str,
    scenario_id: str,
    choice_data: RecordChoice,
    current_user: Dict = Depends(get_current_active_user),
    db=Depends(get_db),
):
    """Record an individual decision choice made during a scenario."""
    if user_id == "me":
        user_id = current_user["id"]

    if current_user["id"] != user_id and current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Forbidden")

    scenario_query = build_mongo_id_query(scenario_id, "scenario_id")

    # Upsert a progress record so the completion endpoint can always find it
    await db.user_progress.update_one(
        {"user_id": ObjectId(user_id), **scenario_query},
        {
            "$setOnInsert": {
                "user_id": ObjectId(user_id),
                "scenario_pk": scenario_id,
                "status": "in-progress",
                "created_at": datetime.now(UTC),
            },
            "$push": {
                "decisions_made": {
                    "choice_text": choice_data.choice_text,
                    "points_awarded": choice_data.points_awarded,
                    "is_correct": choice_data.is_correct,
                    "hard_mode": choice_data.hard_mode,
                    "recorded_at": datetime.now(UTC).isoformat(),
                }
            },
            "$set": {"updated_at": datetime.now(UTC)},
        },
        upsert=True,
    )
    return RecordChoiceResponse(status="recorded", scenario_id=scenario_id)

@router.put("/{user_id}/{scenario_id}", response_model=ProgressResponse)
async def update_progress(
    user_id: str,
    scenario_id: str,
    update_data: ProgressUpdateRequest,
    current_user: Dict = Depends(get_current_active_user),
    db=Depends(get_db),
):
    """Update partial progress fields (e.g., pre_quiz_score) for a scenario."""
    if user_id == "me":
        user_id = current_user["id"]

    if current_user["id"] != user_id and current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Forbidden")

    scenario_query = build_mongo_id_query(scenario_id, "scenario_id")
    update_dict = update_data.model_dump(exclude_unset=True)
    update_dict["updated_at"] = datetime.now(UTC)

    await db.user_progress.update_one(
        {"user_id": ObjectId(user_id), **scenario_query},
        {
            "$set": update_dict,
            "$setOnInsert": {
                "user_id": ObjectId(user_id),
                "scenario_pk": scenario_id,
                "status": "in-progress",
                "created_at": datetime.now(UTC),
            },
        },
        upsert=True,
    )
    return ProgressResponse(status="updated", scenario_id=scenario_id)


@router.post("/{user_id}/{scenario_id}/decision")
async def record_decision(
    user_id: str,
    scenario_id: str,
    mode: str,
    decision_accuracy: float,
    hints_used: int,
    loot_earned: list,
    fragments_earned: list,
    outcome: str,
    total_3d_time: Optional[int] = None,
    current_user: Dict = Depends(get_current_active_user),
    db=Depends(get_db)
):
    """Record a decision made by the user during scenario progression."""
    if user_id == "me":
        user_id = current_user["id"]

    if current_user["id"] != user_id and current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Forbidden")
    scenario_query = build_mongo_id_query(scenario_id, "scenario_id")
    result = await db.user_progress.update_one(
        {"user_id": ObjectId(user_id), **scenario_query},
        {"$set": {
            "mode": mode,
            "decision_accuracy": decision_accuracy,
            "hints_used": hints_used,
            "loot_earned": loot_earned,
            "fragments_earned": fragments_earned,
            "outcome": outcome,
            "total_3d_time": total_3d_time,
            "updated_at": datetime.now(UTC)
        }}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=400, detail="Failed to update progress")
    return {"status": "success", "scenario_id": scenario_id}
    
    return {"message": "Progress updated successfully"}

@router.post("/{user_id}/{scenario_id}/complete", response_model=CompletionResponse)
async def complete_scenario(
    user_id: str,
    scenario_id: str,
    completion_data: ScenarioComplete,
    current_user: Dict = Depends(get_current_active_user),
    db=Depends(get_db)
):
    """Mark scenario as completed and calculate rewards"""
    if user_id == "me":
        user_id = current_user["id"]

    if current_user["id"] != user_id and current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Forbidden")
        
    scenario_query = build_mongo_id_query(scenario_id, "scenario_id")
    # Get progress
    progress = await db.user_progress.find_one({
        "user_id": ObjectId(user_id),
        **scenario_query
    })
    
    if not progress:
        # If no progress doc exists yet, create it now for completion
        await db.user_progress.insert_one({
            "user_id": ObjectId(user_id),
            "scenario_pk": scenario_id, # Link for legacy
            "scenario_id": scenario_id,
            "status": "in-progress",
            "decisions_made": [],
            "created_at": datetime.now(UTC)
        })
        progress = {"decisions_made": []}
    
    # Get scenario for bonus calculations
    scenario = await db.scenarios.find_one(build_mongo_id_query(scenario_id))
    if not scenario:
        raise HTTPException(status_code=404, detail="Scenario definition not found")
    
    # Dynamic chapter count
    chapter_count = 5
    if scenario.get("story", {}).get("chapters"):
        chapter_count = len(scenario["story"]["chapters"])
    elif scenario.get("chapters"):
        chapter_count = len(scenario["chapters"])

    # Calculate final score with bonuses
    final_score = completion_data.score
    bonus_xp = 0

    # No hints bonus (check if 0 hints used or explicitly marked)
    if completion_data.hints_used == 0 or completion_data.no_hints_used:
        bonus_objectives = scenario.get("scoring", {}).get("bonus_objectives", {})
        bonus_xp += bonus_objectives.get("no_hints", {}).get("points", 25)

    # All evidence bonus
    if completion_data.all_evidence_found:
        bonus_objectives = scenario.get("scoring", {}).get("bonus_objectives", {})
        bonus_xp += bonus_objectives.get("all_evidence", {}).get("points", 50)

    # Time bonus (if completed quickly)
    estimated_duration = scenario.get("estimated_duration", 20)
    if completion_data.total_duration < estimated_duration:
        bonus_objectives = scenario.get("scoring", {}).get("bonus_objectives", {})
        bonus_xp += bonus_objectives.get("time_bonus", {}).get("points", 25)

    total_xp = final_score + bonus_xp
    progress_payload = cast(Dict[str, Any], progress if isinstance(progress, dict) else {})
    performance_metrics = progress_payload.get("performance_metrics")
    performance_metrics = performance_metrics if isinstance(performance_metrics, dict) else {}
    prior_accuracy = float(performance_metrics.get("accuracy_score", 0.5) or 0.5)
    prior_signal_count = int(performance_metrics.get("total_duration", 60) or 60)
    
    # Increment mission completion count separately to ensure it is always recorded
    await db.users.update_one(
        {"_id": ObjectId(user_id)},
        {"$inc": {"game_stats.scenarios_completed": 1}}
    )
    
    # Update progress to completed
    await db.user_progress.update_one(
        {
            "user_id": ObjectId(user_id),
            **scenario_query
        },
        {
            "$set": {
                "status": "completed",
                "quiz_score": completion_data.quiz_score,
                "hard_mode": completion_data.hard_mode,
                "outcome": completion_data.outcome,
                "performance_metrics": {
                    "completion_time": datetime.now(UTC),
                    "total_duration": completion_data.total_duration,
                    "accuracy_score": completion_data.decision_accuracy,
                    "efficiency_rating": calculate_efficiency(
                        completion_data.total_duration,
                        estimated_duration
                    )
                },
                "scoring": {
                    "points_earned": completion_data.score,
                    "time_bonus": bonus_xp,
                    "hint_penalty": (progress.get("hints_used", 0) if isinstance(progress, dict) else 0) * 10,
                    "final_score": total_xp
                },
                "updated_at": datetime.now(UTC)
            }
        }
    )
    
    # Generate xAPI statements for bloom_mastery calculation
    # We simulate chapter-by-chapter mastery based on the overall accuracy
    tracker = XAPITracker(db)
    user_name = current_user.get("username") or current_user.get("sub") or user_id
    chapters_survived = completion_data.chapters_completed if completion_data.chapters_completed is not None else chapter_count
    
    for ch in range(chapters_survived):
        bloom = tracker._infer_bloom_level(ch)
        # Give a slight variance to the score around the average accuracy
        chapter_score = min(100.0, max(0.0, completion_data.decision_accuracy + (ch - 2) * 5.0))
        await tracker.create_statement(
            user_id=user_id,
            user_name=user_name,
            verb=XAPIVerbType.ANSWERED.value,
            activity_id=f"scenarios/{scenario_id}/chapter/{ch+1}",
            activity_name=f"{scenario.get('title', 'Scenario')} - Chapter {ch+1}",
            activity_description="User answered a challenge",
            result={
                "success": chapter_score >= 60,
                "score": {"scaled": chapter_score, "raw": chapter_score, "min": 0, "max": 100},
                "extensions": {
                    "https://cyber-hunter.edu/extensions/bloom-level": bloom,
                    "https://cyber-hunter.edu/extensions/chapter": ch + 1
                }
            }
        )
    
    # Award XP to user using internal helper
    from backend.api.users import _apply_xp
    
    # Update personalization based on completion
    from backend.ai.personalisation import personalisation_engine
    
    # Calculate companion XP for challenge completion
    companion_xp = calculate_companion_xp_from_completion(completion_data, scenario)
    
    # Generate loot
    loot_task = generate_loot(user_id, completion_data, scenario, db)
    
    # Run independent async operations concurrently via asyncio.gather
    import asyncio
    adaptive_engine = AdaptiveLearningEngine(db)
    # Apply XP exactly once, outside the gather: if any other task in the gather raises, the
    # fallback below used to apply the same XP a second time.
    try:
        xp_result = await _apply_xp(user_id, max(1, total_xp), db)
    except Exception as xp_err:
        import logging
        logging.getLogger(__name__).error(f"Failed to apply XP: {xp_err}")
        xp_result = {}
    try:
        personalization_result, companion_result, loot, fragments, difficulty_rationale, hint_rationale = await asyncio.gather(
            personalisation_engine.update_personalization_from_completion(
                user_id,
                {
                    "scenario_id": scenario_id,
                    "final_score": total_xp,
                    "accuracy": completion_data.decision_accuracy,
                    "duration": completion_data.total_duration,
                    "decisions": progress.get("decisions_made", [])
                },
                db
            ),
            level_up_companion_from_challenge(user_id, companion_xp, scenario, completion_data, db),
            loot_task,
            generate_fragments(user_id, completion_data, scenario, db),
            adaptive_engine.get_difficulty_recommendation_with_rationale(user_id, str(scenario_id)),
            adaptive_engine.get_hint_recommendation(user_id, str(scenario_id), max(1, chapters_survived)),
        )
    except Exception as gather_err:
        import logging
        logger = logging.getLogger(__name__)
        logger.exception(f"Critical gather error in complete_scenario - falling back to defaults: {gather_err}")
        normalized_accuracy = float(completion_data.decision_accuracy or 0)
        if normalized_accuracy > 1.0:
            normalized_accuracy = normalized_accuracy / 100.0
        hints_used = int(completion_data.hints_used or 0)

        difficulty_recommendation = "maintain"
        difficulty_reason_codes = ["fallback_weighted_signal_band"]
        hint_level = "medium"

        if normalized_accuracy >= 0.82 and hints_used <= 1:
            difficulty_recommendation = "increase"
            difficulty_reason_codes = ["fallback_high_accuracy_low_hints"]
            hint_level = "low"
        elif normalized_accuracy < 0.6 or hints_used >= 3:
            difficulty_recommendation = "decrease"
            difficulty_reason_codes = ["fallback_low_accuracy_or_high_hints"]
            hint_level = "high"

        fallback_data_points = max(1, int(prior_signal_count or 1))
        fallback_confidence = round(min(0.85, max(0.45, 0.55 + (min(fallback_data_points, 240) / 800.0))), 3)
        fallback_policy_variant = "weighted_hysteresis_v1"
        fallback_provenance = {
            "sources": [
                "scenario_completion",
                "prior_progress_metrics",
            ],
            "fallback_mode": True,
        }

        personalization_result = {
            "reason_codes": ["fallback_personalization_from_completion"] + difficulty_reason_codes,
            "confidence": fallback_confidence,
            "data_points": fallback_data_points,
            "signal_provenance": fallback_provenance,
            "supporting_metrics": {
                "normalized_accuracy": normalized_accuracy,
                "hints_used": hints_used,
                "prior_accuracy": prior_accuracy,
                "prior_signal_count": prior_signal_count,
            },
            "adaptation_event": {
                "policy_variant": fallback_policy_variant,
                "decision_mode": "fallback_signal_derived",
            },
        }

        companion_result = {
            "adapted": False,
            "level_up_eligible": False,
            "reason_codes": ["fallback_companion_state_preserved"],
            "confidence": fallback_confidence,
        }

        difficulty_rationale = {
            "recommendation": difficulty_recommendation,
            "reason_codes": difficulty_reason_codes,
            "confidence": fallback_confidence,
            "supporting_metrics": personalization_result["supporting_metrics"],
            "data_points": fallback_data_points,
            "policy_variant": fallback_policy_variant,
            "provenance": fallback_provenance,
        }
        hint_rationale = {
            "hint_level": hint_level,
            "reason_codes": [f"fallback_hint_{hint_level}"] + difficulty_reason_codes,
            "confidence": fallback_confidence,
            "supporting_metrics": personalization_result["supporting_metrics"],
            "data_points": fallback_data_points,
            "policy_variant": fallback_policy_variant,
            "provenance": fallback_provenance,
        }
        loot = []
        fragments = []

    xp_result = xp_result if isinstance(xp_result, dict) else {}
    personalization_result = personalization_result if isinstance(personalization_result, dict) else {}
    companion_result = companion_result if isinstance(companion_result, dict) else {}
    difficulty_rationale = difficulty_rationale if isinstance(difficulty_rationale, dict) else {}
    hint_rationale = hint_rationale if isinstance(hint_rationale, dict) else {}
    policy_variant = str(difficulty_rationale.get("policy_variant") or personalization_result.get("adaptation_event", {}).get("policy_variant") or "weighted_hysteresis_v1")
    loot = loot if isinstance(loot, list) else []
    fragments = fragments if isinstance(fragments, list) else []

    # Track the adaptive decision and correlate to outcome
    try:
        outcome_accuracy_delta = completion_data.decision_accuracy - prior_accuracy
        decision_type = str(difficulty_rationale.get("recommendation") or "maintain")

        await AdaptiveDecisionTracker.record_adaptive_decision(
            db=db,
            user_id=user_id,
            scenario_id=scenario_id,
            decision_type=decision_type,
            prior_accuracy=prior_accuracy,
            prior_signal_count=prior_signal_count,
            policy_variant=policy_variant,
        )
        
        # Correlate decision to outcome (success/neutral/regressed)
        await AdaptiveDecisionTracker.correlate_decision_to_outcome(
            db=db,
            user_id=user_id,
            scenario_id=scenario_id,
            assessment_score_delta=outcome_accuracy_delta,
        )
        
        # Check if learner state is stable enough for level-up
        await LearnerStateStabilityAnalyzer.compute_stable_mastery_profile(
            db=db,
            user_id=user_id,
            window_days=7,
        )
        
        # Determine if companion should level up based on stability
        level_up_decision = await LearnerStateStabilityAnalyzer.should_trigger_companion_level_up(
            db=db,
            user_id=user_id,
        )
        
        if level_up_decision.get("trigger_level_up"):
            companion_result["level_up_eligible"] = True
            companion_result["stability_validated"] = level_up_decision.get("stability_confidence", 0)
        else:
            companion_result["level_up_eligible"] = False
            companion_result["stability_reason"] = level_up_decision.get("reason", "unknown")

        progression_level = int(level_up_decision.get("current_level") or companion_result.get("new_level") or 1)
        progression_accuracy = float(level_up_decision.get("mastery_accuracy") or completion_data.decision_accuracy or 0)
        if progression_accuracy > 1.0:
            progression_accuracy = progression_accuracy / 100.0
        companion_result["progression_profile"] = LearnerStateStabilityAnalyzer.compute_companion_progression_profile(
            current_level=progression_level,
            mastery_accuracy=progression_accuracy,
        )
        companion_result["tone_adaptation_basis"] = "stable_recent_mastery"

        staleness_refresh = await PersonalizationStalenessDetector.trigger_personalization_refresh_if_stale(
            db=db,
            user_id=user_id,
        )
        companion_result["personalization_refresh"] = staleness_refresh

        transfer_signals = await ConceptMapper.compute_all_transfer_signals(db, user_id)
        companion_result["transfer_signals"] = {
            "transfer_count": transfer_signals.get("transfer_count", 0),
            "strongest_transfer": transfer_signals.get("strongest_transfer"),
        }
            
    except Exception as decision_err:
        import logging
        logger = logging.getLogger(__name__)
        logger.exception(f"Decision tracking failed (non-blocking, adaptive state unchanged): {decision_err}")
        # Continue without decision tracking if failure
        companion_result["level_up_eligible"] = companion_result.get("level_up_eligible", False)

    try:
        await db.user_progress.update_one(
            {"user_id": ObjectId(user_id), **scenario_query},
            {
                "$set": {
                    "adaptation_trace": {
                        "policy_variant": policy_variant,
                        "personalization": {
                            "reason_codes": personalization_result.get("reason_codes", []),
                            "confidence": personalization_result.get("confidence", 0.25),
                            "data_points": personalization_result.get("data_points", 0),
                            "provenance": personalization_result.get("signal_provenance", {}),
                            "supporting_metrics": personalization_result.get("supporting_metrics", {}),
                        },
                        "difficulty": difficulty_rationale,
                        "hinting": hint_rationale,
                        "companion": companion_result,
                        "updated_at": datetime.now(UTC).isoformat(),
                    }
                }
            },
        )
    except Exception as attribution_err:
        import logging
        logger = logging.getLogger(__name__)
        logger.exception(f"Failed to persist adaptation trace to database: {attribution_err}")

    # Update avatar cyber_stats
    await _update_cyber_stats(user_id, completion_data, scenario, db)
    
    # Award loot (use canonical string item codes)
    if loot:
        loot_item_codes = [item.get("item_code") for item in loot if isinstance(item, dict) and item.get("item_code")]
        await db.avatars.update_one(
            {"user_id": ObjectId(user_id)},
            {"$addToSet": {"owned_items": {"$each": loot_item_codes}}}
        )
    # Award fragments
    if fragments:
        await db.avatars.update_one(
            {"user_id": ObjectId(user_id)},
            {"$addToSet": {"owned_items": {"$each": fragments}}}
        )

    try:
        session_id = str(progress.get("session_id") or f"{user_id}_{scenario_id}_{int(datetime.now(UTC).timestamp())}")
        engagement_analysis = await SessionEngagementAnalyzer.compute_session_engagement_score(
            db=db,
            user_id=user_id,
            session_id=session_id,
        )
        await db.sessions.update_one(
            {"session_id": session_id},
            {
                "$set": {
                    "session_id": session_id,
                    "user_id": ObjectId(user_id),
                    "scenario_id": str(scenario_id),
                    "start_time": progress.get("created_at") or datetime.now(UTC),
                    "end_time": datetime.now(UTC),
                    "engagement_score": engagement_analysis.get("engagement_score", 0.0),
                    "engagement_phase": engagement_analysis.get("phase_analysis", {}).get("phase", "warm_up"),
                    "intervention_needed": engagement_analysis.get("phase_analysis", {}).get("phase") == "fatigue",
                    "statement_count": engagement_analysis.get("statement_count", 0),
                    "updated_at": datetime.now(UTC),
                }
            },
            upsert=True,
        )
    except Exception as session_err:
        import logging
        logger = logging.getLogger(__name__)
        logger.exception(f"Session engagement analysis failed (non-blocking): {session_err}")

    try:
        latest_deflection = await db.ai_safety_events.find_one(
            {
                "user_id": str(user_id),
                "deflected": True,
                "scenario_id": str(scenario_id),
                "outcome_status": "pending",
            },
            sort=[("timestamp", -1)],
        )
        if latest_deflection:
            deflection_effective = bool(completion_data.decision_accuracy >= 70.0)
            await db.ai_safety_events.update_one(
                {"_id": latest_deflection.get("_id")},
                {
                    "$set": {
                        "outcome_status": "measured",
                        "deflection_effective": deflection_effective,
                        "post_deflection_attempt": True,
                        "measured_at": datetime.now(UTC),
                    }
                },
            )
    except Exception as safety_err:
        import logging
        logger = logging.getLogger(__name__)
        logger.exception(f"AI safety deflection outcome tracking failed: {safety_err}")
    
    return CompletionResponse(
        message="Scenario completed",
        experience_earned=total_xp,
        bonus_xp=bonus_xp,
        loot_earned=loot if isinstance(loot, list) else [],
        fragments_earned=fragments if isinstance(fragments, list) else [],
        leveled_up=xp_result.get("leveled_up", False) if isinstance(xp_result, dict) else False,
        new_level=xp_result.get("new_level") if isinstance(xp_result, dict) else None,
        adaptation_summary={
            "policy_variant": policy_variant,
            "personalization": {
                "reason_codes": personalization_result.get("reason_codes", []) if isinstance(personalization_result, dict) else [],
                "confidence": personalization_result.get("confidence", 0.25) if isinstance(personalization_result, dict) else 0.25,
                "data_points": personalization_result.get("data_points", 0) if isinstance(personalization_result, dict) else 0,
            },
            "difficulty": {
                "recommendation": difficulty_rationale.get("recommendation", "maintain") if isinstance(difficulty_rationale, dict) else "maintain",
                "reason_codes": difficulty_rationale.get("reason_codes", []) if isinstance(difficulty_rationale, dict) else [],
                "confidence": difficulty_rationale.get("confidence", 0.25) if isinstance(difficulty_rationale, dict) else 0.25,
            },
            "hinting": {
                "hint_level": hint_rationale.get("hint_level", "medium") if isinstance(hint_rationale, dict) else "medium",
                "reason_codes": hint_rationale.get("reason_codes", []) if isinstance(hint_rationale, dict) else [],
                "confidence": hint_rationale.get("confidence", 0.25) if isinstance(hint_rationale, dict) else 0.25,
            },
            "companion": companion_result if isinstance(companion_result, dict) else {},
        },
    )
async def _update_cyber_stats(user_id: str, completion_data: ScenarioComplete, scenario: Dict, db) -> None:
    """Update avatar cyber_stats based on scenario completion."""
    try:
        score = completion_data.score or 0
        stat_updates: Dict = {}
        # Map scenario type to stat area
        s_type = (scenario.get("type") or scenario.get("topic") or "").lower()
        if "phishing" in s_type:
            stat_updates["cyber_stats.threat_detection"] = min(100, score)
        elif "password" in s_type:
            stat_updates["cyber_stats.stealth"] = min(100, score)
        elif "social" in s_type:
            stat_updates["cyber_stats.intelligence"] = min(100, score)
        elif "network" in s_type:
            stat_updates["cyber_stats.network_mastery"] = min(100, score)
        stat_updates["cyber_stats.last_updated"] = datetime.now(UTC).isoformat()
        if stat_updates:
            await db.avatars.update_one(
                {"user_id": ObjectId(user_id)},
                {"$set": stat_updates},
                upsert=False,
            )
    except Exception as e:
        import logging
        logging.getLogger(__name__).warning(f"_update_cyber_stats failed (non-critical): {e}")


async def generate_fragments(user_id: str, completion_data: ScenarioComplete, scenario: Dict, db):
    """Award data fragments based on completion conditions"""
    fragments = []
    # frag_001: First completion (any mode, any score)
    fragments.append('frag_001')
    # frag_002: Hard Mode clear
    if completion_data.hard_mode or getattr(completion_data, 'mode', None) == 'hard':
        fragments.append('frag_002')
    # frag_003: decision_accuracy >= 90
    if getattr(completion_data, 'decision_accuracy', 0) >= 90:
        fragments.append('frag_003')
    # frag_004: decision_accuracy == 100
    if getattr(completion_data, 'decision_accuracy', 0) == 100:
        fragments.append('frag_004')
    # frag_005: total_3d_time <= 360
    if completion_data.total_3d_time is not None and completion_data.total_3d_time <= 360:
        fragments.append('frag_005')
    # frag_006: 3rd total completion
    completed_runs = await db.user_progress.count_documents({
        'user_id': ObjectId(user_id),
        'scenario_id': scenario.get('scenario_id'),
        'status': 'completed'
    })
    if completed_runs >= 3:
        fragments.append('frag_006')
    return fragments

def calculate_efficiency(actual_duration: int, estimated_duration: int) -> float:
    """Calculate efficiency rating (0-100)"""
    if actual_duration <= estimated_duration:
        return 100.0
    
    ratio = estimated_duration / actual_duration
    return max(0, min(100, ratio * 100))

async def generate_loot(
    user_id: str,
    completion_data: ScenarioComplete,
    scenario: Dict,
    db
) -> List[Dict]:
    """Generate loot drops based on performance"""
    import random
    
    loot = []
    
    # Base loot chance
    loot_chance = 0.3
    
    # Performance bonuses
    if completion_data.decision_accuracy >= 90:
        loot_chance += 0.2
    if completion_data.hints_used == 0 or completion_data.no_hints_used:
        loot_chance += 0.15
    if completion_data.all_evidence_found:
        loot_chance += 0.15
    
    # Roll for loot
    if random.random() < loot_chance:  # nosec B311
        # Get scenario difficulty for loot rarity
        difficulty = scenario.get("difficulty", "beginner")
        rarity_weights = {
            "beginner": {"common": 0.7, "rare": 0.25, "epic": 0.05},
            "intermediate": {"common": 0.5, "rare": 0.35, "epic": 0.15},
            "advanced": {"common": 0.3, "rare": 0.45, "epic": 0.25},
            "expert": {"common": 0.2, "rare": 0.3, "epic": 0.5}
        }
        weights = rarity_weights.get(difficulty, rarity_weights["beginner"])
        rarity = random.choices(  # nosec B311
            list(weights.keys()),
            weights=list(weights.values())
        )[0]
        # Get random item from cosmetic_items
        items = await db.cosmetic_items.find({"rarity": rarity}).to_list(10)
        if items:
            item = random.choice(items)  # nosec B311
            # Fetch full item doc (if needed)
            item_full = await db.cosmetic_items.find_one({"_id": item["_id"]})
            # Check for duplicate
            avatar = await db.avatars.find_one({"user_id": ObjectId(user_id)})
            unlocked = (avatar.get("owned_items", []) + avatar.get("unlocked_items", [])) if avatar else []
            item_code = item.get("id") or str(item["_id"])
            is_duplicate = item_code in unlocked
            loot.append({
                "type": "cosmetic_item",
                "item_code": item_code,
                "item_name": item_full.get("name", item.get("name")),
                "rarity": rarity,
                "emoji": item_full.get("emoji", item.get("emoji", "ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â°ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¸ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¦ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â½ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â")),
                "lore_text": item_full.get("lore_text") or item_full.get("description", "A mysterious digital artifact."),
                "is_duplicate": is_duplicate
            })
    return loot

def calculate_companion_xp_from_completion(completion_data: ScenarioComplete, scenario: Dict) -> int:
    """Calculate companion XP based on challenge completion"""
    base_xp = 20
    
    # Bonus for high scores
    if completion_data.score >= 90:
        base_xp += 15
    elif completion_data.score >= 75:
        base_xp += 10
    
    # Bonus for no hints
    if completion_data.hints_used == 0 or completion_data.no_hints_used:
        base_xp += 10
    
    # Bonus for all evidence
    if completion_data.all_evidence_found:
        base_xp += 10
    
    # Difficulty multiplier
    difficulty_multipliers = {
        "beginner": 1.0,
        "intermediate": 1.5,
        "advanced": 2.0,
        "expert": 2.5
    }
    multiplier = difficulty_multipliers.get(scenario.get("difficulty", "beginner"), 1.0)
    
    return int(base_xp * multiplier)

async def level_up_companion_from_challenge(
    user_id: str,
    xp_gain: int,
    scenario: Dict,
    completion_data: ScenarioComplete,
    db
):
    """Level up companion and update learning based on challenge completion"""
    companion = await db.ai_companions.find_one({"user_id": ObjectId(user_id)})
    
    if not companion:
        return {
            "adapted": False,
            "reason_codes": ["companion_not_found"],
            "confidence": 0.0,
            "policy_variant": "trend_coupling_v1",
        }
    
    current_xp = companion.get("stats", {}).get("experience_points", 0)
    new_xp = current_xp + xp_gain
    new_level = calculate_companion_level(new_xp)
    old_level = companion.get("stats", {}).get("level", 1)
    # Use new tier dict logic
    old_tier_info = get_sentinel_tier(old_level)
    new_tier_info = get_sentinel_tier(new_level)
    pending_upgrade = companion.get("pending_tier_upgrade", False)
    
    if new_tier_info["tier"] > old_tier_info["tier"]:
        pending_upgrade = True
    
    scenario_type = scenario.get("type", "unknown")
    favorite_scenarios = companion.get("stats", {}).get("favorite_scenarios", [])
    
    if completion_data.score >= 75:
        if scenario_type not in favorite_scenarios:
            favorite_scenarios.append(scenario_type)
            if len(favorite_scenarios) > 10:
                favorite_scenarios = favorite_scenarios[-10:]
    
    skills_learned = companion.get("stats", {}).get("skills_learned", [])
    skill_mapping = {
        "phishing": "phishing_detection",
        "malware": "malware_analysis",
        "social_engineering": "social_engineering_defense",
        "network_security": "network_analysis",
        "cryptography": "cryptographic_analysis"
    }
    
    new_skill = skill_mapping.get(scenario_type)
    if new_skill and new_skill not in skills_learned:
        skills_learned.append(new_skill)
    
    bond_level = companion.get("stats", {}).get("bond_level", 1)
    if completion_data.score >= 80:
        if new_xp > (bond_level * 200):
            bond_level = min(10, bond_level + 1)
    
    mission_outcome = "neutral"
    if completion_data.score >= 90:
        mission_outcome = "heroic_success"
    elif completion_data.score >= 75:
        mission_outcome = "successful_run"
    elif completion_data.score >= 60:
        mission_outcome = "unstable_outcome"
    else:
        mission_outcome = "critical_failure"
    
    # --- Companion visual wearables ---
    accessories = companion.get("appearance", {}).get("accessories", [])
    # Add antenna at level 4, visor at level 8
    if new_level >= 4 and "antenna" not in accessories:
        accessories.append("antenna")
    if new_level >= 8 and "visor" not in accessories:
        accessories.append("visor")
    await db.ai_companions.update_one(
        {"user_id": ObjectId(user_id)},
        {
            "$set": {
                "stats.experience_points": new_xp,
                "stats.level": new_level,
                "stats.favorite_scenarios": favorite_scenarios,
                "stats.skills_learned": skills_learned,
                "stats.bond_level": bond_level,
                "pending_tier_upgrade": pending_upgrade,
                "recent_changes": {
                    "last_scenario_type": scenario_type,
                    "last_skill_learned": new_skill,
                    "previous_level": old_level,
                    "current_level": new_level,
                    "last_mission_outcome": mission_outcome
                },
                "updated_at": datetime.now(UTC),
                "appearance.accessories": accessories
            },
            "$inc": {
                "stats.interactions_count": 1
            }
        }
    )
    
    # Adapt personality based on user's success patterns (reuse fetched companion)
    adaptation_summary = await adapt_companion_personality(user_id, scenario, completion_data, db, companion=companion)
    return adaptation_summary


async def adapt_companion_personality(
    user_id: str,
    scenario: Dict,
    completion_data: ScenarioComplete,
    db,
    companion: dict[str, Any] | None,
):
    """Adapt companion personality based on user's performance and reactions"""
    if not companion:
        companion = await db.ai_companions.find_one({"user_id": ObjectId(user_id)})
    
    if not companion:
        return {
            "adapted": False,
            "reason_codes": ["companion_not_found"],
            "confidence": 0.0,
            "policy_variant": "trend_coupling_v1",
        }

    user_doc = await db.users.find_one(
        {"_id": ObjectId(user_id)},
        {
            "ai_personalization.profile_state": 1,
            "ai_personalization.adaptation_events": {"$slice": -6},
        },
    )
    profile_state = (((user_doc or {}).get("ai_personalization") or {}).get("profile_state") or {})
    state_confidence = float(profile_state.get("confidence", 0.25) or 0.25)
    state_data_points = int(profile_state.get("data_points", 0) or 0)

    if state_confidence < 0.55 or state_data_points < 3:
        return {
            "adapted": False,
            "reason_codes": ["insufficient_stable_signal"],
            "confidence": round(state_confidence, 3),
            "policy_variant": "trend_coupling_v1",
        }

    adaptive_behavior = companion.get("adaptive_behavior", {})
    last_adaptation = adaptive_behavior.get("last_adaptation")
    if isinstance(last_adaptation, str):
        try:
            last_adaptation_dt = datetime.fromisoformat(last_adaptation.replace("Z", "+00:00"))
            if datetime.now(UTC) - last_adaptation_dt < timedelta(hours=12):
                return {
                    "adapted": False,
                    "reason_codes": ["companion_cooldown_active"],
                    "confidence": round(state_confidence, 3),
                    "policy_variant": "trend_coupling_v1",
                }
        except ValueError:
            pass
    
    # Get user's recent performance
    recent_progress = await db.user_progress.find(
        {"user_id": ObjectId(user_id), "status": "completed"}
    ).sort("updated_at", -1).limit(5).to_list(5)
    
    if len(recent_progress) < 3:
        return {
            "adapted": False,
            "reason_codes": ["insufficient_recent_progress"],
            "confidence": round(state_confidence, 3),
            "policy_variant": "trend_coupling_v1",
        }
    
    # Analyze performance patterns
    avg_score = sum(
        p.get("scoring", {}).get("final_score", 0) 
        for p in recent_progress
    ) / len(recent_progress)
    
    # Adapt mood based on stable trends + learner-state
    current_mood = companion.get("personality", {}).get("mood", "encouraging")
    new_mood = current_mood

    if avg_score > 85 and profile_state.get("perseverance") in {"high", "medium"}:
        new_mood = "celebratory"
    elif avg_score < 60 or "decision_accuracy" in (profile_state.get("improvement_areas") or []):
        new_mood = "focused"
    else:
        new_mood = "encouraging"

    # Adapt interaction style based on learner-state and hint profile
    avg_hints = sum(p.get("hints_used", 0) for p in recent_progress) / len(recent_progress)
    interaction_style = "supportive"
    if profile_state.get("decision_style") == "analytical" and avg_hints <= 1.0:
        interaction_style = "analytical"
    
    # Update personality if it should change
    updates = {}
    if new_mood != current_mood:
        updates["personality.mood"] = new_mood
    if interaction_style != companion.get("personality", {}).get("interaction_style"):
        updates["personality.interaction_style"] = interaction_style
    updates["personality.coaching_mode"] = "guided_questions"
    
    # Store adaptive behavior patterns
    adaptive_behavior["last_adaptation"] = datetime.now(UTC).isoformat()
    adaptive_behavior["performance_based_mood"] = new_mood
    adaptive_behavior["interaction_style"] = interaction_style
    adaptive_behavior["avg_recent_score"] = avg_score
    adaptive_behavior["adaptation_provenance"] = {
        "reason_codes": [
            "stable_trend_adaptation",
            "low_hint_profile" if avg_hints <= 1.0 else "supportive_hint_profile",
        ],
        "confidence": round(state_confidence, 3),
        "state_data_points": state_data_points,
        "signal_snapshot": {
            "avg_recent_score": round(avg_score, 2),
            "avg_recent_hints": round(avg_hints, 2),
            "decision_style": profile_state.get("decision_style", "balanced"),
            "improvement_areas": profile_state.get("improvement_areas", []),
        },
        "policy_variant": "trend_coupling_v1",
    }
    
    updates["adaptive_behavior"] = adaptive_behavior
    updates["updated_at"] = datetime.now(UTC)
    
    if updates:
        await db.ai_companions.update_one(
            {"user_id": ObjectId(user_id)},
            {"$set": updates}
        )

    return {
        "adapted": True,
        "reason_codes": adaptive_behavior.get("adaptation_provenance", {}).get("reason_codes", []),
        "confidence": round(state_confidence, 3),
        "new_mood": new_mood,
        "interaction_style": interaction_style,
        "policy_variant": "trend_coupling_v1",
    }