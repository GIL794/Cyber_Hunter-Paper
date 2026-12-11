"""
Skill Tracking API
Tracks intro skill checks and updates user skill points
"""

import logging
import re
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional
from bson import ObjectId
from datetime import datetime, UTC

from backend.database import get_db
from backend.auth.utils import get_current_active_user

router = APIRouter()
logger = logging.getLogger(__name__)


class IntroSkillCheck(BaseModel):
    scenario_id: str
    node_id: str
    choice_id: str
    skill_name: str
    difficulty: int
    success: bool
    roll_total: int
    xp_awarded: int
    skill_id: Optional[str] = None


def map_skill_to_category(skill_name: str) -> str:
    """
    Map fine-grained skill names from intro metadata to specialized cybersecurity domains.
    Categories: network_verification | threat_intelligence | forensics_evidence | social_influence
    """
    words = set(re.findall(r"[^\W\d_]+", skill_name.lower()))
    
    # Domain: Network Verification (Formerly Technical)
    network_keywords = [
        "network", "packet", "port", "firewall", "router", "traffic", "dns", "ip", "protocol"
    ]
    
    # Domain: Forensics & Evidence (Expanded Technical)
    forensics_keywords = [
        "forensics", "evidence", "headers", "url", "malware", "sandbox", "binary", "hex", "checksum", "artifact"
    ]
    
    # Domain: Threat Intelligence (Formerly Analytical)
    intelligence_keywords = [
        "threat", "intelligence", "investigation", "pattern", "actor", "osint", "reconnaissance", "attribution"
    ]
    
    # Domain: Social Influence (Formerly Social)
    social_keywords = [
        "communication", "briefing", "social", "engineering", "influence", "phishing", "deception", "awareness"
    ]

    if any(k in words for k in network_keywords):
        return "network_verification"
    if any(k in words for k in forensics_keywords):
        return "forensics_evidence"
    if any(k in words for k in intelligence_keywords):
        return "threat_intelligence"
    if any(k in words for k in social_keywords):
        return "social_influence"
        
    return "forensics_evidence" # Default to forensics as it's the core of detective work


@router.post("/intro-check")
async def track_intro_skill_check(
    payload: IntroSkillCheck,
    db=Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    """Track an intro skill check and update user skill points."""
    user_id = current_user["id"]

    if not ObjectId.is_valid(user_id):
        raise HTTPException(status_code=400, detail="Invalid user ID")

    user = await db.users.find_one({"_id": ObjectId(user_id)})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    skill_category = map_skill_to_category(payload.skill_name)
    success_bonus = 2 if payload.success else 0
    delta = max(1, payload.difficulty // 5) + success_bonus

    # Calculate new XP and Level
    current_xp = user.get("xp", 0)
    new_xp = current_xp + payload.xp_awarded
    new_level = int(new_xp / 100) + 1
    now = datetime.now(UTC)

    # Update user skill points and sync XP/Level
    skill_path = f"game_stats.skill_points.{skill_category}"
    await db.users.update_one(
        {"_id": ObjectId(user_id)},
        {
            "$inc": {
                skill_path: delta,
                "game_stats.experience_points": payload.xp_awarded,
            },
            "$set": {
                "xp": new_xp,
                "level": new_level,
                "updated_at": now
            },
        },
    )

    # Record intro skill check event for analytics
    await db.intro_skill_checks.insert_one(
        {
            "user_id": ObjectId(user_id),
            "scenario_id": payload.scenario_id,
            "node_id": payload.node_id,
            "choice_id": payload.choice_id,
            "skill_name": payload.skill_name,
            "skill_id": payload.skill_id,
            "difficulty": payload.difficulty,
            "success": payload.success,
            "roll_total": payload.roll_total,
            "xp_awarded": payload.xp_awarded,
            "skill_category": skill_category,
            "created_at": datetime.now(UTC),
        }
    )

    # Grant specific items based on intro skill performance
    if payload.success and "network" in payload.skill_name.lower():
        try:
            success_count = await db.intro_skill_checks.count_documents({
                "user_id": ObjectId(user_id),
                "success": True,
                "skill_name": {"$regex": "network", "$options": "i"}
            })
            if success_count >= 3:
                await db.avatars.update_one(
                    {"user_id": ObjectId(user_id)},
                    {"$addToSet": {"unlocked_items": "advanced_scanner"}, "$set": {"updated_at": datetime.now(UTC)}},
                    upsert=True
                )
        except Exception as exc:
            logger.warning("Failed to grant advanced_scanner unlock for user %s: %s", user_id, exc)

    return {
        "message": "Intro skill check recorded",
        "skill_category": skill_category,
        "points_gained": delta,
        "skill_id": payload.skill_id,
    }
