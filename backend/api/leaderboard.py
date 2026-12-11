"""
Leaderboard API
Returns all registered users sorted by XP (descending) for the Hub leaderboard.
"""

from fastapi import APIRouter, Depends
from typing import List, Dict

from backend.database import get_db
from backend.auth.utils import get_current_active_user

router = APIRouter()


@router.get("/", response_model=List[Dict])
async def get_leaderboard(
    limit: int = 50,
    current_user: Dict = Depends(get_current_active_user),
    db=Depends(get_db),
):
    """
    Returns up to `limit` users sorted by experience_points descending.
    Each entry contains: rank, user_id, username, display_name, level, xp, character_class, is_current_user.
    """
    pipeline = [
        {"$match": {"is_active": {"$ne": False}}},
        # Prefer root 'xp' for sorting, fall back to game_stats if necessary
        {"$addFields": {
            "effective_xp": {"$ifNull": ["$xp", {"$ifNull": ["$game_stats.experience_points", 0]}]}
        }},
        {"$sort": {"effective_xp": -1}},
        {"$limit": limit},
        {
            "$project": {
                "_id": 1,
                "username": 1,
                "display_name": {"$ifNull": ["$profile.display_name", "$username"]},
                "level": {"$ifNull": ["$level", {"$ifNull": ["$profile.level", 1]}]},
                "xp": "$effective_xp",
                "character_class": {"$ifNull": ["$game_stats.character_class", "Operative"]},
            }
        },
    ]

    cursor = db.users.aggregate(pipeline)
    entries = []
    rank = 1
    current_user_id = current_user.get("id", "")

    async for doc in cursor:
        entry = {
            "rank": rank,
            "user_id": str(doc["_id"]),
            "username": doc.get("username", "Unknown"),
            "display_name": doc.get("display_name", doc.get("username", "Unknown")),
            "level": int(doc.get("level", 1)),
            "xp": int(doc.get("xp", 0)),
            "character_class": doc.get("character_class", "Operative"),
            "is_current_user": str(doc["_id"]) == current_user_id,
        }
        entries.append(entry)
        rank += 1

    return entries
