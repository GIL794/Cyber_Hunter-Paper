"""
Sentinel Tier Utility
Calculates the AI companion tier based on the user's companion level.
"""


def get_sentinel_tier(user_level: int) -> dict:
    """Return the sentinel tier dict for a given level."""
    if user_level <= 5:
        return {
            "tier": 1,
            "label": "INITIALISED",
            "color": "cyan"
        }
    elif user_level < 15:
        return {
            "tier": 2,
            "label": "ENHANCED",
            "color": "magenta"
        }
    else:
        return {
            "tier": 3,
            "label": "ADVANCED",
            "color": "yellow"
        }
