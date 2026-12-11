"""
Personalization Staleness Detection
Monitors profile age and signal decay; auto-refresh stale personalization
"""

from datetime import datetime, UTC, timedelta
from typing import Dict, Any
from bson import ObjectId


class PersonalizationStalenessDetector:
    """Detect and manage stale personalization profiles"""

    @staticmethod
    async def compute_profile_staleness(db, user_id: str) -> Dict[str, Any]:
        """
        Measure currency of personalization profile.
        
        Returns staleness level and whether auto-refresh is needed.
        """
        if not hasattr(db, "users"):
            return {
                "staleness": "db_users_unavailable",
                "staleness_level": "current",
                "should_refresh": False,
                "profile_age_days": None,
                "recent_signal_count": 0,
            }

        query: Dict[str, Any]
        try:
            query = {"_id": ObjectId(user_id)}
        except Exception:
            query = {"_id": user_id}

        user_doc = await db.users.find_one(query)
        if not user_doc:
            return {
                "staleness": "user_not_found",
                "staleness_level": "user_not_found",
                "should_refresh": False,
            }

        ai_pers = user_doc.get("ai_personalization", {})
        if not isinstance(ai_pers, dict):
            return {
                "staleness": "invalid_structure",
                "should_refresh": True,
                "reason": "ai_personalization not dict",
            }

        profile_state = ai_pers.get("profile_state", {})
        last_updated = profile_state.get("last_updated")

        if not last_updated:
            return {
                "staleness": "never_updated",
                "should_refresh": True,
                "reason": "no_profile_history",
            }

        # Parse timestamp
        if isinstance(last_updated, str):
            try:
                last_updated = datetime.fromisoformat(
                    last_updated.replace("Z", "+00:00")
                )
            except (ValueError, AttributeError):
                return {
                    "staleness": "unparseable_timestamp",
                    "staleness_level": "unparseable_timestamp",
                    "should_refresh": True,
                }

        if not isinstance(last_updated, datetime):
            return {
                "staleness": "invalid_timestamp_type",
                "staleness_level": "invalid_timestamp_type",
                "should_refresh": True,
            }

        now = datetime.now(UTC)
        age_days = (now - last_updated).days
        age_hours = (now - last_updated).total_seconds() / 3600.0

        # Data points in profile (recency matters)
        adaptation_events = ai_pers.get("adaptation_events", [])
        recent_events = []
        if isinstance(adaptation_events, list):
            cutoff = now - timedelta(days=7)
            for event in adaptation_events:
                event_ts = event.get("timestamp")
                if isinstance(event_ts, str):
                    try:
                        event_ts = datetime.fromisoformat(event_ts.replace("Z", "+00:00"))
                        if event_ts > cutoff:
                            recent_events.append(event)
                    except (ValueError, AttributeError):
                        pass

        # Staleness thresholds
        if age_days > 30:
            staleness = "very_stale"
            should_refresh = True
        elif age_days > 14:
            staleness = "stale"
            # Refresh if also low signal
            should_refresh = len(recent_events) < 2
        elif age_days > 7 and len(recent_events) == 0:
            staleness = "stale_no_signal"
            should_refresh = True
        else:
            staleness = "current"
            should_refresh = False

        return {
            "staleness": staleness,
            "staleness_level": staleness,
            "profile_age_hours": round(age_hours, 1),
            "profile_age_days": age_days,
            "recent_signal_count": len(recent_events),
            "should_refresh": should_refresh,
            "last_updated": last_updated.isoformat() if last_updated else None,
        }

    @staticmethod
    async def trigger_personalization_refresh_if_stale(
        db, user_id: str
    ) -> Dict[str, Any]:
        """
        Automatically refresh stale profiles by recomputing personalization.
        
        Returns refresh status and new profile metrics.
        """
        staleness = (
            await PersonalizationStalenessDetector.compute_profile_staleness(db, user_id)
        )

        if not staleness.get("should_refresh"):
            return {"refreshed": False, "reason": "profile_still_fresh"}

        # Re-compute personalization from current history
        from backend.ai.personalisation import personalisation_engine

        completion_data = {"scenario_id": "staleness_refresh_trigger"}
        try:
            result = await personalisation_engine.update_personalization_from_completion(
                user_id, completion_data, db
            )

            return {
                "refreshed": True,
                "reason": f"triggered_by_{staleness.get('staleness')}",
                "new_confidence": result.get("confidence"),
                "data_points": result.get("data_points"),
                "reason_codes": result.get("reason_codes", []),
            }
        except Exception as e:
            return {
                "refreshed": False,
                "reason": "refresh_failed",
                "error": str(e),
            }

    @staticmethod
    def apply_staleness_penalty(
        base_confidence: float, staleness_info: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        Reduce recommendation confidence if profile is stale.
        
        Penalty increases with staleness severity.
        """
        staleness = staleness_info.get("staleness", "current")

        penalty_map = {
            "current": 1.0,              # No penalty
            "db_users_unavailable": 1.0, # Test doubles / no user store available
            "stale": 0.75,               # 25% penalty
            "stale_no_signal": 0.60,     # 40% penalty
            "very_stale": 0.50,          # 50% penalty
            "never_updated": 0.40,       # 60% penalty
        }

        penalty_factor = penalty_map.get(staleness, 0.40)
        penalized_confidence = base_confidence * penalty_factor

        # Floor: maintain minimum pedagogical confidence
        final_confidence = max(0.2, penalized_confidence)

        return {
            "original_confidence": round(base_confidence, 3),
            "penalty_factor": round(penalty_factor, 3),
            "penalty_applied": round(1.0 - penalty_factor, 3),
            "penalized_confidence": round(final_confidence, 3),
            "penalty_reason": f"profile_{staleness}",
        }
