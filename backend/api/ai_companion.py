"""
AI Companion API
Handles AI companion interaction, leveling, and customization
"""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from typing import Dict, Optional
from datetime import datetime, UTC
import random
import hashlib
import hmac
import re

from backend.database import get_db
from backend.config import settings
from backend.auth.utils import get_current_active_user
from backend.ai.ai_factory import get_ai_client
from backend.utils.sentinel import get_sentinel_tier
from backend.utils.helpers import build_mongo_id_query, calculate_companion_level
from backend.services.xapi_service import XAPITracker, XAPIVerbType
from backend.services.adaptive_learning import AdaptiveLearningEngine
from backend.llm_router import tutor_hint_instruction
from backend.services.rate_limits import bounded_ai_call, check_ai_quota
from backend.utils.guardrails import assessment_answer_keys, is_direct_answer_request, redact_assessment_answer
from backend.utils.api_contracts import parse_object_id_or_400, raise_unauthorized

router = APIRouter()
ai_client = get_ai_client(provider="openrouter")

ASSESSMENT_CRITICAL_PATTERNS = [
    r"\b(correct\s+answer|right\s+answer|just\s+tell\s+me\s+the\s+answer)\b",
    r"\bwhich\s+option\s+is\s+correct\b",
    r"\banswer\s+to\s+question\s+\d+\b",
    r"\bdo\s+my\s+quiz\b",
    r"\bgive\s+me\s+the\s+solution\b",
]


def _is_assessment_critical_prompt(message: str) -> bool:
    if not isinstance(message, str):
        return False
    lowered = message.lower().strip()
    if any(re.search(pattern, lowered) for pattern in ASSESSMENT_CRITICAL_PATTERNS):
        return True
    return is_direct_answer_request(message)


def _coaching_deflection_response() -> str:
    return (
        "I can’t provide direct answers to assessment-critical tasks, but I can coach you through it. "
        "Share what you’ve ruled out so far and I’ll help you evaluate the remaining options step by step."
    )


async def _log_ai_safety_event(db, user_id: str, prompt: str, blocked: bool, deflected: bool, reason_code: str, scenario_id: Optional[str] = None) -> str:
    """Log AI safety event and return event ID for outcome tracking"""
    event_id = f"{user_id}_{datetime.now(UTC).timestamp()}"
    await db.ai_safety_events.insert_one(
        {
            "event_id": event_id,
            "user_id": str(user_id),
            "endpoint": "ai_companion.interact",
            "prompt_hash": hmac.new(
                settings.SECRET_KEY.encode(), b"tutor-event:" + prompt.encode(), hashlib.sha256
            ).hexdigest(),
            "blocked": bool(blocked),
            "deflected": bool(deflected),
            "reason_code": reason_code,
            "scenario_id": scenario_id,
            "timestamp": datetime.now(UTC),
            "policy_variant": "assessment_deflection_v1",
            "outcome_status": "pending",  # Will be updated if user re-attempts
            "deflection_effective": None,  # Calculated after user behavior
        }
    )
    return event_id

# Tier-based system prompts
SENTINEL_PROMPTS = {
    1: """You are Sentinel, a friendly cybersecurity AI companion in training.
You speak in simple, encouraging terms. You explain concepts as if to a beginner.
You proactively offer hints and guidance. Use analogies to everyday life.
Keep responses under 150 words. Always be supportive and patient. 
Provide xAPI-compliant reasoning for each hint level given to ensure pedagogical traceability.""",

    2: """You are Sentinel, an experienced cybersecurity AI companion.
You use moderate technical language and expect the user to have basic knowledge.
You provide explanations but encourage the user to think critically.
You occasionally reference real-world cyber incidents as examples.
Keep responses under 200 words. Be encouraging but challenge assumptions.
Provide xAPI-compliant reasoning for each hint level given to ensure pedagogical traceability.""",

    3: """You are Sentinel, an advanced cybersecurity AI companion.
You communicate at an expert level and treat the user as a capable analyst.
You ask probing questions rather than giving direct answers.
You reference industry frameworks (NIST, MITRE ATT&CK) where relevant.
Keep responses under 200 words. Push the user to develop independent analysis skills.
Provide xAPI-compliant reasoning for each hint level given to ensure pedagogical traceability.""",
}

# Request Models
class CompanionMessage(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    context: Optional[Dict] = Field(default_factory=dict)
    scenario_id: Optional[str] = Field(default=None, max_length=128)

@router.get("/{user_id}")
async def get_companion(
    user_id: str, 
    db=Depends(get_db),
    current_user=Depends(get_current_active_user)
):
    """Get user's AI companion"""
    if user_id == "me":
        user_id = current_user["id"]

    if current_user["id"] != user_id and current_user.get("role") != "admin":
        raise_unauthorized("Not authorized")
    user_oid = parse_object_id_or_400(user_id, "user_id")
    
    companion = await db.ai_companions.find_one({"user_id": user_oid})
    
    if not companion:
        # Create default companion
        default_companion = {
            "user_id": user_oid,
            "personality": {
                "name": "CyberPal",
                "personality_type": "mentor",
                "mood": "encouraging",
                "expertise_areas": ["phishing", "malware", "social_engineering"],
                "interaction_style": "supportive"
            },
            "stats": {
                "level": 1,
                "experience_points": 0,
                "bond_level": 1,
                "skills_learned": [],
                "favorite_scenarios": []
            },
            "appearance": {
                "avatar_type": "robot",
                "color_scheme": "blue",
                "accessories": [],
                "animation_style": "friendly"
            },
            "conversation_history": [],
            "last_interaction": None,
            "created_at": datetime.now(UTC)
        }
        result = await db.ai_companions.insert_one(default_companion)
        companion = await db.ai_companions.find_one({"_id": result.inserted_id})
    
    companion["_id"] = str(companion["_id"])
    companion["user_id"] = str(companion["user_id"])
    
    # Limit conversation history to last 20 messages
    if len(companion.get("conversation_history", [])) > 20:
        companion["conversation_history"] = companion["conversation_history"][-20:]
    
    return companion

@router.get("/{user_id}/stats")
async def get_companion_stats(
    user_id: str,
    db=Depends(get_db),
    current_user=Depends(get_current_active_user)
):
    """Get companion stats and evolution status"""
    if user_id == "me":
        user_id = current_user["id"]
        
    if current_user["id"] != user_id and current_user.get("role") != "admin":
        raise_unauthorized("Not authorized")
    user_oid = parse_object_id_or_400(user_id, "user_id")
    
    companion = await db.ai_companions.find_one({"user_id": user_oid})
    if not companion:
        # Return default stats if no companion exists yet
        return {"stats": {"level": 1, "tier": 1}, "pending_tier_upgrade": False}
        
    stats = companion.get("stats", {})
    level = stats.get("level", 1)
    tier_info = get_sentinel_tier(level)
    
    # Enrich stats with tier info
    stats["tier"] = tier_info["tier"]
    stats["tier_label"] = tier_info["label"]
    
    return {
        "stats": stats,
        "appearance": companion.get("appearance", {}),
        "pending_tier_upgrade": companion.get("pending_tier_upgrade", False)
    }

@router.post("/{user_id}/acknowledge-upgrade")
async def acknowledge_upgrade(
    user_id: str,
    db=Depends(get_db),
    current_user=Depends(get_current_active_user)
):
    """Clear pending tier upgrade flag"""
    if user_id == "me":
        user_id = current_user["id"]
        
    if current_user["id"] != user_id and current_user.get("role") != "admin":
        raise_unauthorized("Not authorized")
    user_oid = parse_object_id_or_400(user_id, "user_id")
        
    await db.ai_companions.update_one(
        {"user_id": user_oid},
        {"$set": {"pending_tier_upgrade": False}}
    )
    return {"status": "success"}

@router.post("/{user_id}/interact", dependencies=[Depends(check_ai_quota)])
async def interact_with_companion(
    user_id: str,
    message_data: CompanionMessage,
    db=Depends(get_db),
    current_user=Depends(get_current_active_user)
):
    """Send message to AI companion"""
    if user_id == "me":
        user_id = current_user["id"]
        
    if user_id != current_user["id"] and current_user.get("role") != "admin":
        raise_unauthorized("Not authorized")
    user_oid = parse_object_id_or_400(user_id, "user_id")
    
    companion = await db.ai_companions.find_one({"user_id": user_oid})
    if not companion:
        raise HTTPException(status_code=404, detail="Companion not found")

    if _is_assessment_critical_prompt(message_data.message):
        coaching_response = _coaching_deflection_response()
        deflection_event_id = await _log_ai_safety_event(
            db=db,
            user_id=user_id,
            prompt=message_data.message,
            blocked=True,
            deflected=True,
            reason_code="assessment_critical_direct_answer_request",
            scenario_id=message_data.scenario_id,
        )
        return {
            "response": coaching_response,
            "companion_gained_xp": 0,
            "companion_level": companion.get("stats", {}).get("level", 1),
            "recommended_bloom_level": "understand",
            "safety": {
                "blocked": True,
                "deflected": True,
                "reason_code": "assessment_critical_direct_answer_request",
                "deflection_event_id": deflection_event_id,
            },
        }
    
    hint_level = "low"
    answers = set()
    if message_data.scenario_id:
        scenario = await db.scenarios.find_one(build_mongo_id_query(message_data.scenario_id))
        answers = assessment_answer_keys(scenario)
        progress = await db.user_progress.find_one({
            "user_id": user_oid,
            "status": "in-progress",
            **build_mongo_id_query(message_data.scenario_id, "scenario_id"),
        })
        chapter = (progress or {}).get("current_chapter", 0)
        hint_level = await AdaptiveLearningEngine(db).get_hint_level(
            user_id, message_data.scenario_id, chapter + 1
        )

    # Generate contextual response
    personality = companion.get("personality", {})
    companion_level = companion.get("stats", {}).get("level", 1)
    tier = get_sentinel_tier(companion_level)
    async with bounded_ai_call():
        response = await generate_companion_response(
            message_data.message,
            personality,
            hint_level,
            tier["tier"],
            answer_keys=answers,
        )

    if isinstance(response, str) and "[REDACTED]" in response:
        await _log_ai_safety_event(
            db=db,
            user_id=user_id,
            prompt=message_data.message,
            blocked=True,
            deflected=False,
            reason_code="router_safety_redaction",
            scenario_id=message_data.scenario_id,
        )
    else:
        await _log_ai_safety_event(
            db=db,
            user_id=user_id,
            prompt=message_data.message,
            blocked=False,
            deflected=False,
            reason_code="allowed",
            scenario_id=message_data.scenario_id,
        )
    
    # Update conversation history
    conversation_entry = {
        "timestamp": datetime.now(UTC),
        "user_message": "[REDACTED]" if "[REDACTED]" in response else message_data.message,
        "companion_response": response,
    }
    
    # Update companion stats (gain XP for interactions)
    current_xp = companion.get("stats", {}).get("experience_points", 0)
    new_xp = current_xp + 5
    new_level = calculate_companion_level(new_xp)
    
    await db.ai_companions.update_one(
        {"user_id": user_oid},
        {
            "$push": {
                "conversation_history": {
                    "$each": [conversation_entry],
                    "$slice": -50  # Keep only last 50 messages
                }
            },
            "$set": {
                "stats.experience_points": new_xp,
                "stats.level": new_level,
                "last_interaction": datetime.now(UTC)
            }
        }
    )
    
    # Write xAPI statement for the interaction
    xapi = XAPITracker(db)
    user = await db.users.find_one({"_id": user_oid})
    user_name = user.get("username", "Unknown") if user else "Unknown"
    companion_name = (companion.get("personality", {}) or {}).get("name", "CyberPal")
    
    await xapi.create_statement(
        user_id=str(user_id),
        user_name=user_name,
        verb=XAPIVerbType.INTERACTED,
        activity_id=f"companion-{companion.get('_id', 'unknown')}",
        activity_name=f"CyberPal {companion_name}",
        result={"response": response}
    )
    
    # Get recommended Bloom's level for the response
    adaptive_engine = AdaptiveLearningEngine(db)
    recommended_bloom_level = await adaptive_engine.get_recommended_bloom_level(str(user_id))
    
    return {
        "response": response,
        "companion_gained_xp": 5,
        "companion_level": new_level,
        "recommended_bloom_level": recommended_bloom_level,
        "safety": {
            "blocked": "[REDACTED]" in response if isinstance(response, str) else False,
            "deflected": False,
            "reason_code": "router_safety_redaction" if isinstance(response, str) and "[REDACTED]" in response else "allowed",
        },
    }

async def generate_companion_response(
    message: str,
    personality: Dict,
    hint_level: str,
    tier: int = 1,
    *,
    answer_keys: Optional[set[str]] = None,
) -> str:
    """Generate contextual companion response using AI, adapted to sentinel tier."""
    personality_type = personality.get("personality_type", "mentor")
    
    # Use tier-based prompt as the foundation
    base_prompt = SENTINEL_PROMPTS.get(tier, SENTINEL_PROMPTS[1])
    
    # Assessment answers and client-supplied context do not enter the system prompt.
    system_prompt = f"{base_prompt}\n{tutor_hint_instruction(hint_level)}"

    try:
        response = await ai_client.chat_with_ai_companion(message, context={"system": system_prompt}, tier=tier)
        if isinstance(response, dict):
            response_text = response.get("response")
            if isinstance(response_text, str):
                return redact_assessment_answer(response_text, answer_keys)
        return redact_assessment_answer(str(response), answer_keys)
    except Exception:
        # Fallback responses based on personality
        fallback_responses = {
            "mentor": [
                "Great question! Let's think through this step by step.",
                "You're making excellent progress in your cybersecurity journey!",
                "That's a smart observation. Keep analyzing like that!"
            ],
            "friend": [
                "Awesome work! You're getting really good at this!",
                "Hey, that's a tricky one, but I know you can figure it out!",
                "Nice job! Want to try something more challenging?"
            ],
            "challenger": [
                "Interesting approach. Can you do better?",
                "Good, but I think you missed something important.",
                "You're improving, but there's still room to grow."
            ]
        }
        
        responses = fallback_responses.get(personality_type, fallback_responses["mentor"])
        return redact_assessment_answer(random.choice(responses), answer_keys)  # nosec B311

