"""
Scenario Management API Endpoints
Handles scenario listing, retrieval, and gameplay
"""

import logging
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from typing import List, Optional, Dict
from datetime import datetime, UTC

from backend.database import get_db
from backend.utils.helpers import build_mongo_id_query, serialize_mongo
from backend.auth.utils import get_current_active_user, get_current_user_optional
from backend.ai.ai_factory import get_ai_client
from backend.config import settings
from backend.services.xapi_service import XAPITracker, XAPIVerbType
from backend.services.adaptive_learning import AdaptiveLearningEngine
from backend.utils.api_contracts import parse_object_id_or_400

from backend.services.rate_limits import bounded_ai_call, check_ai_quota
from backend.utils.guardrails import assessment_answer_keys, redact_assessment_answer

router = APIRouter()
logger = logging.getLogger(__name__)
ai_client = get_ai_client(settings.AI_PROVIDER)
DEFAULT_INTRO_TEMPLATE = {
    "visual_theme": {
        "background": "#0b0f2a",
        "accent_colors": ["#00ffcc", "#ff00ff", "#ffff00"],
        "font_family": "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace"
    },
    "nodes": [
        {
            "id": "node-1",
            "title": "Incoming Transmission",
            "character": {
                "name": "AI Handler",
                "role": "Mission Briefing System"
            },
            "text": "Operative, a new cybersecurity mission is available. Prepare for briefing.",
            "choices": [
                { "id": "ack", "label": "Acknowledge", "next": "node-2" },
                { "id": "details", "label": "Request Details", "next": "node-2" }
            ]
        },
        {
            "id": "node-2",
            "title": "Mission Context",
            "character": {
                "name": "AI Companion",
                "role": "Advisor"
            },
            "text": "You'll investigate a suspicious email. Watch for spoofed domains, failed authentication, and social engineering.",
            "choices": [
                { "id": "proceed", "label": "Proceed", "next": "final" }
            ]
        },
        {
            "id": "final",
            "title": "Begin Mission",
            "text": "Initiating operation. Stay stealthy. Trace patterns. Avoid exploits.",
            "choices": []
        }
    ]
}

# Response Models (Phase 5: optional fields so GET scenario never fails for sparse docs;
# chapters + intro included so response stays aligned with Phases 1–4 and frontend play flow)
class ScenarioDetail(BaseModel):
    id: str = Field(alias="_id")
    title: str = ""
    description: str = ""
    story: Optional[Dict] = None
    type: str = ""
    difficulty: str = ""
    category: Optional[str] = ""
    learning_objectives: Optional[List[str]] = None
    estimated_duration: Optional[int] = 0
    content: Optional[Dict] = None
    scoring: Optional[Dict] = None
    tags: Optional[List[str]] = None
    chapters: Optional[List[Dict]] = None
    intro: Optional[Dict] = None
    recommended_difficulty: Optional[str] = None

    model_config = {"populate_by_name": True}

async def lazy_seed_scenarios(db):
    """Ensure at least the basic scenarios exist. Includes top-level chapters and intro for full playability."""
    if await db.scenarios.count_documents({}) == 0:
        story_chapters = [
            {
                "title": "Initial Email Assessment",
                "description": "A suspicious email claims your account will be disabled unless you act immediately.",
                "options": [
                    {
                        "text": "Inspect sender address and links first",
                        "correct": True,
                        "points": 30,
                        "explanation": "Correct. Verification before action prevents phishing success.",
                    },
                    {
                        "text": "Click the link immediately",
                        "correct": False,
                        "points": 0,
                        "explanation": "Incorrect. Urgency is a common phishing tactic.",
                    },
                ],
            }
        ]
        # Content and decision_points (for prompt alignment with Phase 3 canonical shape)
        content = {
            "decision_points": [
                {"chapter": 0, "question": "What is your first safe action?"},
            ]
        }
        # Top-level chapters for frontend (canonical shape: narrative, decision_point.options + prompt)
        dp_list = content.get("decision_points", [])
        chapters = []
        for i, ch in enumerate(story_chapters):
            dp = dp_list[i] if i < len(dp_list) else {}
            chapters.append({
                "title": ch["title"],
                "narrative": ch.get("description", ""),
                "decision_point": {
                    "options": ch.get("options", []),
                    "prompt": dp.get("question", "CHOOSE YOUR ACTION"),
                },
            })
        # Intro compatible with IntroSequence (visual_theme + nodes)
        intro = {
            "visual_theme": {
                "background": "#0b0f2a",
                "accent_colors": ["#00ffcc", "#ff00ff", "#ffff00"],
                "font_family": "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
            },
            "nodes": [
                {
                    "id": "node-1",
                    "title": "Incoming Transmission",
                    "character": {"name": "AI Handler", "role": "Mission Briefing System"},
                    "text": "Operative, a new cybersecurity mission is available. Prepare for briefing.",
                    "choices": [
                        {"id": "ack", "label": "Acknowledge", "next": "node-2"},
                        {"id": "details", "label": "Request Details", "next": "node-2"},
                    ],
                },
                {
                    "id": "node-2",
                    "title": "Mission Context",
                    "character": {"name": "AI Companion", "role": "Advisor"},
                    "text": "You'll investigate a suspicious email. Watch for spoofed domains, failed authentication, and social engineering.",
                    "choices": [{"id": "proceed", "label": "Proceed", "next": "final"}],
                },
                {
                    "id": "final",
                    "title": "Begin Mission",
                    "text": "Initiating operation. Stay stealthy. Trace patterns. Avoid exploits.",
                    "choices": [],
                },
            ],
        }
        phishing = {
            "_id": "phishing_email_investigation_2026",
            "title": "Phishing Email Investigation",
            "description": "An urgent email has arrived in your inbox claiming to be from your company's IT department. Investigate the headers and links.",
            "type": "phishing",
            "category": "Email Security",
            "difficulty": "beginner",
            "district": "downtown",
            "is_active": True,
            "estimated_duration": 15,
            "learning_objectives": ["Identify fake sender addresses", "Analyze suspicious links", "Recognize social engineering"],
            "story": {"chapters": story_chapters},
            "content": content,
            "scoring": {"max_score": 30, "per_chapter": 30},
            "tags": ["phishing", "email", "security"],
            "chapters": chapters,
            "intro": intro,
            "quiz": [
                {
                    "id": 1,
                    "text": "Which of these is a common indicator of a phishing email?",
                    "options": [
                        { "id": "a", "text": "Urgent or threatening language", "correct": True },
                        { "id": "b", "text": "Generic greeting (e.g., Dear Customer)", "correct": True },
                        { "id": "c", "text": "Mismatched sender domain", "correct": True },
                        { "id": "d", "text": "All of the above", "correct": True },
                    ],
                },
                {
                    "id": 2,
                    "text": "What should you do if you receive a suspicious email in your inbox?",
                    "options": [
                        { "id": "a", "text": "Click the link to verify it", "correct": False },
                        { "id": "b", "text": "Reply to the sender for clarification", "correct": False },
                        { "id": "c", "text": "Report it according to company policy", "correct": True },
                        { "id": "d", "text": "Forward it to your colleagues", "correct": False },
                    ],
                },
            ],
        }
        scenario_id = phishing.pop("_id")
        await db.scenarios.update_one(
            {"_id": scenario_id}, {"$setOnInsert": phishing}, upsert=True
        )

@router.get("/ai-available")
async def check_ai_available():
    """Check if AI features are available"""
    is_available = any(
        [
            bool(settings.OPENAI_API_KEY),
            bool(settings.OPENROUTER_API_KEY),
            bool(settings.GOOGLE_AI_API_KEY),
            bool(settings.GROQ_API_KEY),
        ]
    )
    return {
        "ai_available": is_available,
        "features": {
            "hints": is_available,
            "companion": is_available,
            "scenario_generation": is_available
        }
    }

SCENARIO_CATALOG_FIELDS = {
    key: 1 for key in (
        "_id", "scenario_id", "title", "description", "type", "difficulty", "is_active",
        "category", "estimated_duration", "tags", "learning_objectives", "image_url",
    )
}


@router.get("/")
async def list_scenarios(db=Depends(get_db)):
    """List all active scenarios"""
    await lazy_seed_scenarios(db)
    scenarios = await db.scenarios.find({
        "$or": [
            {"is_active": True},
            {"is_active": {"$exists": False}}
        ]
    }, SCENARIO_CATALOG_FIELDS).to_list(10)
    serialized = serialize_mongo(scenarios)
    # Ensure each scenario has scenario_id for frontend (hub expects scenario_id or _id)
    for s in serialized:
        if isinstance(s, dict) and "scenario_id" not in s and "_id" in s:
            s["scenario_id"] = str(s["_id"])
    return serialized


@router.get("/recommend")
async def recommend_scenario(
    db=Depends(get_db),
    current_user: Dict = Depends(get_current_active_user),
):
    """Return a simple next-best mission recommendation for the authenticated user."""
    await lazy_seed_scenarios(db)

    active_scenarios = await db.scenarios.find(
        {
            "$or": [
                {"is_active": True},
                {"is_active": {"$exists": False}},
            ]
        },
        SCENARIO_CATALOG_FIELDS,
    ).to_list(length=100)

    if not active_scenarios:
        raise HTTPException(status_code=404, detail="No scenarios available")

    user_id = str(current_user.get("id") or "")
    user_oid = parse_object_id_or_400(user_id, "user_id")
    completed_progress = await db.user_progress.find(
        {
            "user_id": user_oid,
            "status": "completed",
        },
        {
            "scenario_id": 1,
            "scenario_pk": 1,
            "_id": 0,
        },
    ).to_list(length=500)

    completed_ids = {
        str(entry.get("scenario_id") or entry.get("scenario_pk") or "")
        for entry in completed_progress
        if entry.get("scenario_id") or entry.get("scenario_pk")
    }

    serialized_scenarios = serialize_mongo(active_scenarios)
    for scenario in serialized_scenarios:
        if isinstance(scenario, dict) and "scenario_id" not in scenario and "_id" in scenario:
            scenario["scenario_id"] = str(scenario["_id"])

    recommended = None
    for scenario in serialized_scenarios:
        scenario_id = str(scenario.get("scenario_id") or scenario.get("_id") or "")
        if scenario_id and scenario_id not in completed_ids:
            recommended = scenario
            break

    if recommended is None:
        recommended = serialized_scenarios[0]

    completed_count = len(completed_ids)
    reason = (
        "Personalized based on your learning progress"
        if completed_count > 0
        else "Recommended starting mission"
    )

    return {
        "scenario": recommended,
        "reason": reason,
    }

def _ensure_scenario_detail_shape(data: dict) -> dict:
    """Inject default keys so sparse scenario docs validate as ScenarioDetail (Phase 5).
    Preserves chapters and intro from Phases 2–4 so GET response stays playable."""
    out = dict(data)
    if "_id" in out:
        out["_id"] = str(out["_id"])
    out.setdefault("story", {})
    out.setdefault("content", {})
    out.setdefault("scoring", {})
    out.setdefault("tags", [])
    out.setdefault("learning_objectives", [])
    out.setdefault("category", "")
    out.setdefault("estimated_duration", 0)
    out.setdefault("title", "")
    out.setdefault("description", "")
    out.setdefault("type", "")
    out.setdefault("difficulty", "")
    out.setdefault("chapters", [])
    out.setdefault("intro", {})
    return out


@router.get("/{scenario_id}", response_model=ScenarioDetail)
async def get_scenario(
    scenario_id: str, 
    db=Depends(get_db),
    current_user: Optional[Dict] = Depends(get_current_user_optional)
):
    """Get detailed scenario information"""
    await lazy_seed_scenarios(db)
    scenario = await db.scenarios.find_one(build_mongo_id_query(scenario_id))
    if not scenario:
        raise HTTPException(status_code=404, detail="Scenario not found")

    scenario = serialize_mongo(scenario)
    scenario_detail = _ensure_scenario_detail_shape(scenario)
    
    if current_user:
        engine = AdaptiveLearningEngine(db)
        rec_diff = await engine.get_difficulty_recommendation(current_user["id"], scenario_id)
        scenario_detail["recommended_difficulty"] = rec_diff
        
    return scenario_detail

@router.get("/{scenario_id}/intro")
async def get_intro_sequence(scenario_id: str, db=Depends(get_db)):
    """Return intro sequence data for a scenario, or default template if missing.

    Response is designed to be returned within 500ms (single DB read; no N+1).
    """
    scenario = await db.scenarios.find_one(
        build_mongo_id_query(scenario_id),
        {"intro": 1},  # Only fetch intro field (projection)
    )
    if not scenario:
        raise HTTPException(status_code=404, detail="Scenario not found")

    intro = scenario.get("intro") or DEFAULT_INTRO_TEMPLATE
    return {"scenario_id": scenario_id, "intro": intro}

@router.post("/{scenario_id}/intro/start")
async def record_intro_start(
    scenario_id: str,
    db=Depends(get_db),
    current_user=Depends(get_current_active_user)
):
    """Record that the user started the intro sequence"""
    user_id = current_user["id"]
    user_name = current_user.get("username") or current_user.get("sub") or user_id
    tracker = XAPITracker(db)
    await tracker.create_statement(
        user_id=user_id,
        user_name=user_name,
        verb=XAPIVerbType.EXPERIENCED.value,
        activity_id=f"scenarios/{scenario_id}/intro",
        activity_name="Scenario Intro Sequence",
        activity_description="User experienced the intro sequence"
    )
    return {"message": "Intro start recorded"}

@router.post("/{scenario_id}/intro/choice")
async def record_intro_choice(
    scenario_id: str,
    payload: Dict,
    db=Depends(get_db),
    current_user=Depends(get_current_active_user)
):
    """Record a choice made during the intro sequence"""
    user_id = current_user["id"]
    user_name = current_user.get("username") or current_user.get("sub") or user_id
    tracker = XAPITracker(db)
    choice_id = payload.get("choice_id")
    node_id = payload.get("node_id")
    await tracker.create_statement(
        user_id=user_id,
        user_name=user_name,
        verb=XAPIVerbType.ANSWERED.value,
        activity_id=f"scenarios/{scenario_id}/intro/{node_id}",
        activity_name="Intro Choice",
        activity_description="User selected a choice in intro",
        result={
            "response": str(choice_id),
            "extensions": {
                "https://cyber-hunter.edu/extensions/intro-node": node_id
            }
        }
    )
    return {"message": "Intro choice recorded"}

@router.post("/{scenario_id}/intro/skip")
async def record_intro_skip(
    scenario_id: str,
    db=Depends(get_db),
    current_user=Depends(get_current_active_user)
):
    """Record that the user skipped the intro sequence"""
    user_id = current_user["id"]
    user_name = current_user.get("username") or current_user.get("sub") or user_id
    tracker = XAPITracker(db)
    await tracker.create_statement(
        user_id=user_id,
        user_name=user_name,
        verb=XAPIVerbType.SKIPPED.value,
        activity_id=f"scenarios/{scenario_id}/intro",
        activity_name="Scenario Intro Sequence",
        activity_description="User skipped the intro sequence"
    )
    return {"message": "Intro skip recorded"}

@router.post("/{scenario_id}/intro/complete")
async def record_intro_complete(
    scenario_id: str,
    db=Depends(get_db),
    current_user=Depends(get_current_active_user)
):
    """Record that the user completed the intro sequence"""
    user_id = current_user["id"]
    user_name = current_user.get("username") or current_user.get("sub") or user_id
    tracker = XAPITracker(db)
    await tracker.create_statement(
        user_id=user_id,
        user_name=user_name,
        verb=XAPIVerbType.COMPLETED.value,
        activity_id=f"scenarios/{scenario_id}/intro",
        activity_name="Scenario Intro Sequence",
        activity_description="User completed the intro sequence",
        result={"completion": True}
    )
    return {"message": "Intro completion recorded"}

@router.post("/{scenario_id}/start")
async def start_scenario(
    scenario_id: str,
    db=Depends(get_db),
    current_user=Depends(get_current_active_user)
):
    """
    Start a new scenario session
    
    Creates user_progress entry and game_session
    """
    user_id = current_user["id"]
    user_oid = parse_object_id_or_400(user_id, "user_id")
    
    # Verify scenario exists
    scenario = await db.scenarios.find_one(build_mongo_id_query(scenario_id))
    if not scenario:
        raise HTTPException(status_code=404, detail="Scenario not found")
    
    scenario_id_value = scenario.get("_id")
    
    # Check if already in progress
    existing_progress = await db.user_progress.find_one({
        "user_id": user_oid,
        "scenario_id": scenario_id_value,
        "status": "in-progress"
    })
    
    if existing_progress:
        return {
            "message": "Scenario already in progress",
            "progress_id": str(existing_progress["_id"]),
            "session_id": str(existing_progress.get("session_id"))
        }
    
    # Get user's avatar for equipment bonuses
    avatar = await db.avatars.find_one({"user_id": user_oid})
    
    # Calculate equipment bonuses
    equipment_bonuses = calculate_equipment_bonuses(avatar)
    
    # Create game session
    game_session = {
        "user_id": user_oid,
        "scenario_id": scenario_id_value,
        "avatar_loadout": avatar,
        "equipment_bonuses": equipment_bonuses,
        "rpg_stats": {
            "health": 100 + equipment_bonuses.get("health_bonus", 0),
            "energy": 100 + equipment_bonuses.get("energy_bonus", 0),
            "skill_multipliers": equipment_bonuses.get("skill_multipliers", {})
        },
        "loot_earned": [],
        "experience_multiplier": 1.0 + equipment_bonuses.get("xp_bonus", 0),
        "created_at": datetime.now(UTC)
    }
    
    session_result = await db.game_sessions.insert_one(game_session)
    session_id = session_result.inserted_id
    
    # Create progress entry
    progress_doc = {
        "user_id": user_oid,
        "scenario_id": scenario_id_value,
        "session_id": session_id,
        "status": "in-progress",
        "current_chapter": 0,
        "decisions_made": [],
        "evidence_collected": [],
        "hints_used": 0,
        "performance_metrics": {
            "start_time": datetime.now(UTC),
            "completion_time": None,
            "total_duration": 0,
            "accuracy_score": 0,
            "efficiency_rating": 0
        },
        "scoring": {
            "points_earned": 0,
            "time_bonus": 0,
            "hint_penalty": 0,
            "final_score": 0
        },
        "created_at": datetime.now(UTC),
        "updated_at": datetime.now(UTC)
    }
    
    result = await db.user_progress.insert_one(progress_doc)
    
    return {
        "message": "Scenario started",
        "progress_id": str(result.inserted_id),
        "session_id": str(session_id),
        "equipment_bonuses": equipment_bonuses
    }

def calculate_equipment_bonuses(avatar: Optional[Dict]) -> Dict:
    """Calculate stat bonuses from equipped items"""
    if not avatar:
        return {
            "health_bonus": 0,
            "energy_bonus": 0,
            "xp_bonus": 0,
            "skill_multipliers": {"technical": 1.0, "social": 1.0, "analytical": 1.0}
        }
    
    bonuses = {
        "health_bonus": 0,
        "energy_bonus": 0,
        "xp_bonus": 0,
        "skill_multipliers": {"technical": 1.0, "social": 1.0, "analytical": 1.0}
    }
    
    equipment = avatar.get("equipment", {})
    
    # Equipment bonus mapping
    equipment_stats = {
        "advanced_scanner": {"technical": 1.2, "xp_bonus": 0.1},
        "forensic_kit": {"analytical": 1.3, "health_bonus": 20},
        "social_analyzer": {"social": 1.25, "energy_bonus": 15},
        "encryption_shield": {"health_bonus": 50, "technical": 1.1}
    }
    
    # Apply equipment bonuses
    for slot, item_id in equipment.items():
        if item_id and item_id in equipment_stats:
            item_stats = equipment_stats[item_id]
            for stat, value in item_stats.items():
                if stat in ["technical", "social", "analytical"]:
                    bonuses["skill_multipliers"][stat] *= value
                else:
                    bonuses[stat] += value
    
    return bonuses

@router.post("/{scenario_id}/hint", dependencies=[Depends(check_ai_quota)])
async def get_scenario_hint(
    scenario_id: str,
    current_user=Depends(get_current_active_user),
    db=Depends(get_db)
):
    """
    Get AI-generated hint for current scenario progress
    
    Returns AI hint if API is available, otherwise returns static hint
    """
    user_id = current_user["id"]
    user_oid = parse_object_id_or_400(user_id, "user_id")
    
    # Verify scenario exists
    scenario = await db.scenarios.find_one(build_mongo_id_query(scenario_id))
    if not scenario:
        raise HTTPException(status_code=404, detail="Scenario not found")
    
    # Get user's current progress
    scenario_id_value = scenario.get("_id")
    progress = await db.user_progress.find_one({
        "user_id": user_oid,
        "scenario_id": scenario_id_value,
        "status": "in-progress"
    })
    
    # Prepare context for hint generation
    scenario_context = {
        "id": scenario_id,
        "title": scenario.get("title"),
        "type": scenario.get("type"),
        "description": scenario.get("description"),
        "difficulty": scenario.get("difficulty")
    }
    
    # Identify hint level using adaptive engine
    engine = AdaptiveLearningEngine(db)
    hint_level = await engine.get_hint_level(user_id, scenario_id_value, progress.get("current_chapter", 0) if progress else 0)
    
    user_progress_data = {
        "current_chapter": progress.get("current_chapter", 0) if progress else 0,
        "evidence_collected": progress.get("evidence_collected", []) if progress else [],
        "decisions_made": progress.get("decisions_made", []) if progress else [],
        "hint_level": hint_level
    }
    
    # Try to get AI hint if available
    try:
        async with bounded_ai_call():
            ai_hint = await ai_client.generate_hint(scenario_context, user_progress_data)
        return {
            "hint": redact_assessment_answer(ai_hint, assessment_answer_keys(scenario)),
            "ai_generated": True,
            "source": "llm_router"
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.warning("AI hint generation failed, falling back to static hint: %s", e)
    
    # Fallback to static hints (Phase 6: support both story.chapters and top-level chapters)
    current_chapter = progress.get("current_chapter", 0) if progress else 0
    story = scenario.get("story") if isinstance(scenario.get("story"), dict) else {}
    chapters = (story.get("chapters") or scenario.get("chapters") or []) if isinstance(story, dict) else (scenario.get("chapters") or [])
    if not isinstance(chapters, list):
        chapters = []
    current_chapter = max(0, min(current_chapter, len(chapters) - 1)) if chapters else 0
    current_chapter_data = chapters[current_chapter] if current_chapter < len(chapters) else None

    static_hint = None
    if current_chapter_data:
        # Prefer decision_point.hint_text (top-level chapters from Phase 2/3/4)
        dp = current_chapter_data.get("decision_point") if isinstance(current_chapter_data, dict) else None
        if dp and isinstance(dp, dict):
            static_hint = dp.get("hint_text")
        if not static_hint and isinstance(current_chapter_data, dict):
            # Else decision_points[0].hint_text (story.chapters shape)
            dpoints = current_chapter_data.get("decision_points") or []
            if dpoints and isinstance(dpoints[0], dict):
                static_hint = dpoints[0].get("hint_text")
    if not static_hint and isinstance(scenario.get("content"), dict):
        content_dps = (scenario.get("content") or {}).get("decision_points") or []
        if current_chapter < len(content_dps) and isinstance(content_dps[current_chapter], dict):
            static_hint = content_dps[current_chapter].get("hint_text")
    
    # Generic hints based on scenario type
    if not static_hint:
        type_hints = {
            "phishing": "Check the email headers, sender address, and look for urgency tactics.",
            "malware": "Examine system processes, network connections, and file modifications.",
            "social_engineering": "Verify the identity of the person contacting you. Legitimate organizations won't ask for sensitive information.",
            "network_security": "Review network logs, firewall rules, and unusual traffic patterns.",
            "incident_response": "Follow the incident response lifecycle: identify, contain, eradicate, recover.",
            "cryptography": "Review encryption methods, key management, and implementation details.",
            "web_security": "Check for common vulnerabilities: XSS, SQL injection, CSRF, and authentication issues."
        }
        static_hint = type_hints.get(scenario.get("type", ""), "Review the evidence carefully and look for inconsistencies.")
    
    return {
        "hint": redact_assessment_answer(static_hint, assessment_answer_keys(scenario)),
        "ai_generated": False,
        "source": "static"
    }