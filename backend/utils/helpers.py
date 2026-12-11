"""
Helper Utilities
Common utility functions used throughout the application
"""

from typing import Any, Dict
from bson import ObjectId


def serialize_mongo(value: Any) -> Any:
    """
    Recursively convert MongoDB types (e.g., ObjectId) into JSON-safe types.

    Args:
        value: Any value to serialize

    Returns:
        JSON-serializable value
    """
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, dict):
        return {key: serialize_mongo(val) for key, val in value.items()}
    if isinstance(value, list):
        return [serialize_mongo(item) for item in value]
    return value


def build_mongo_id_query(value: Any, field: str = "_id") -> Dict[str, Any]:
    """
    Build a query that supports ObjectId or string identifiers.

    Args:
        value: Identifier value
        field: Field name to query

    Returns:
        MongoDB query dict
    """
    if isinstance(value, ObjectId):
        return {field: value}
    if isinstance(value, str) and ObjectId.is_valid(value):
        return {field: {"$in": [ObjectId(value), value]}}
    return {field: value}


def calculate_companion_level(experience_points: int) -> int:
    """
    Calculate AI companion level from experience points.

    Companion uses a slower, square-root-based progression to differentiate
    from user leveling (which is linear, see users.py:_apply_xp and frontend gameUtils.js).
    This creates diminishing difficulty as the user progresses and ensures the
    companion evolves more slowly than the user.

    Formula: floor((xp / 100) ** 0.5) + 1, capped at level 50

    Args:
        experience_points: Total XP earned by the companion

    Returns:
        Companion level (1-50)
    """
    return min(50, int((experience_points / 100) ** 0.5) + 1)
