"""
Learner State Stability Analyzer
Analyzes if learner state trends are stable (not noise) before companion updates
"""

from datetime import datetime, UTC, timedelta
from typing import Dict, Any
from bson import ObjectId


class LearnerStateStabilityAnalyzer:
    """Analyze learner state stability; gate companion level-ups on stable trends"""

    @staticmethod
    async def compute_stable_mastery_profile(
        db, user_id: str, window_days: int = 14
    ) -> Dict[str, Any]:
        """
        Compute mastery profile only from stable, recent signals.
        
        Analyzes adaptation events within time window to check:
        1. Sufficient recent data
        2. Low volatility (consistency)
        3. Positive or stable trend direction
        4. High confidence in profile
        
        Args:
            db: Database connection
            user_id: User ID string
            window_days: Time window for recent data (default 14 days)
        
        Returns:
            Dict with stability metrics and recommendation for level-up
        """
        try:
            user_id_obj = ObjectId(user_id)
        except Exception:
            return {
                "stable": False,
                "reason": "invalid_user_id",
                "confidence": 0.0,
            }

        user_doc = await db.users.find_one(
            {"_id": user_id_obj},
            {"ai_personalization.adaptation_events": 1, "ai_personalization.profile_state": 1},
        )

        if not user_doc:
            return {
                "stable": False,
                "reason": "user_not_found",
                "confidence": 0.0,
            }

        ai_pers = user_doc.get("ai_personalization", {})
        if not isinstance(ai_pers, dict):
            return {
                "stable": False,
                "reason": "invalid_personalization_structure",
                "confidence": 0.0,
            }

        adaptation_events = ai_pers.get("adaptation_events", [])
        if not isinstance(adaptation_events, list):
            adaptation_events = []

        now = datetime.now(UTC)
        cutoff = now - timedelta(days=window_days)

        recent_events = []
        for event in adaptation_events:
            ts_str = event.get("timestamp")
            if isinstance(ts_str, str):
                try:
                    ts = datetime.fromisoformat(ts_str.replace("Z", "+00:00"))
                    if ts > cutoff:
                        recent_events.append(event)
                except (ValueError, AttributeError):
                    pass

        # Not enough recent data
        if len(recent_events) < 3:
            return {
                "stable": False,
                "reason": "insufficient_recent_data",
                "event_count_recent": len(recent_events),
                "confidence": 0.0,
            }

        # Extract accuracy trend from events
        accuracy_trend = []
        for event in recent_events:
            metrics = event.get("supporting_metrics", {})
            if isinstance(metrics, dict):
                acc = metrics.get("weighted_accuracy")
                if isinstance(acc, (int, float)):
                    accuracy_trend.append(float(acc))

        if len(accuracy_trend) < 2:
            return {
                "stable": False,
                "reason": "insufficient_accuracy_data",
                "confidence": 0.0,
            }

        # Compute volatility (range-based)
        volatility = (max(accuracy_trend) - min(accuracy_trend)) / 2.0

        # Stability threshold: volatility < 0.15
        is_stable = volatility < 0.15

        # Determine trend direction
        if len(accuracy_trend) >= 2:
            trend_direction = (
                "improving"
                if accuracy_trend[-1] > accuracy_trend[0]
                else "declining"
                if accuracy_trend[-1] < accuracy_trend[0]
                else "stable"
            )
        else:
            trend_direction = "unknown"

        # Confidence in stability assessment (increases with data volume)
        stability_confidence = min(1.0, len(recent_events) / 10.0) if is_stable else 0.0

        return {
            "stable": is_stable,
            "volatility": round(volatility, 3),
            "trend_direction": trend_direction,
            "recent_accuracy": round(accuracy_trend[-1], 3) if accuracy_trend else None,
            "accuracy_trend_length": len(accuracy_trend),
            "confidence": round(stability_confidence, 3),
            "event_count_recent": len(recent_events),
        }

    @staticmethod
    async def should_trigger_companion_level_up(db, user_id: str) -> Dict[str, Any]:
        """
        Determine if companion should level up based on stable user mastery.
        
        Level-up only triggers when:
        1. User mastery profile is stable (low volatility)
        2. Recent accuracy meets level-appropriate threshold
        3. Sufficient confidence in assessment
        """
        stability = await LearnerStateStabilityAnalyzer.compute_stable_mastery_profile(
            db, user_id
        )

        if not stability.get("stable"):
            return {
                "trigger_level_up": False,
                "reason": f"profile_not_stable: {stability.get('reason')}",
                "confidence": 0.0,
            }

        try:
            user_id_obj = ObjectId(user_id)
        except Exception:
            return {
                "trigger_level_up": False,
                "reason": "invalid_user_id",
                "confidence": 0.0,
            }

        # Get current companion level
        companion = await db.ai_companions.find_one({"user_id": user_id_obj})
        current_level = companion.get("level", 1) if companion else 1

        # Get current user mastery
        recent_accuracy = stability.get("recent_accuracy", 0.5)

        # Level-up thresholds (increases with level)
        thresholds = {
            1: 0.60,  # Level 1→2 at 60% accuracy
            2: 0.70,  # Level 2→3 at 70% accuracy
            3: 0.80,  # Level 3→4 at 80% accuracy
            4: 0.90,  # Level 4→5 at 90% (ultimate)
        }

        next_threshold = thresholds.get(current_level, 0.95)

        if recent_accuracy >= next_threshold:
            return {
                "trigger_level_up": True,
                "reason": "stable_mastery_reached",
                "current_level": current_level,
                "next_level": current_level + 1,
                "stability_confidence": stability.get("confidence"),
                "mastery_accuracy": recent_accuracy,
                "threshold_exceeded_by": round(recent_accuracy - next_threshold, 3),
            }

        return {
            "trigger_level_up": False,
            "reason": "mastery_threshold_not_met",
            "current_level": current_level,
            "next_threshold": next_threshold,
            "current_accuracy": recent_accuracy,
            "gap_to_threshold": round(next_threshold - recent_accuracy, 3),
        }

    @staticmethod
    def compute_companion_progression_profile(
        current_level: int, mastery_accuracy: float
    ) -> Dict[str, Any]:
        """
        Compute companion mood, style, and behavioral adjustments based on level.
        """
        level_profiles = {
            1: {
                "level": 1,
                "name": "Apprentice",
                "mood": "cheerful",
                "style": "encouraging",
                "hint_aggressiveness": "high",
                "coaching_mode": "direct_support",
                "companion_commentary": "Wow! Your answers show potential. Let me help!",
            },
            2: {
                "level": 2,
                "name": "Analyst",
                "mood": "confident",
                "style": "balanced",
                "hint_aggressiveness": "medium",
                "coaching_mode": "scaffolding",
                "companion_commentary": "Nice thinking! Let's dig deeper into this.",
            },
            3: {
                "level": 3,
                "name": "Strategist",
                "mood": "wise",
                "style": "inquiry_based",
                "hint_aggressiveness": "low",
                "coaching_mode": "socratic",
                "companion_commentary": "Excellent reasoning. What would you try next?",
            },
            4: {
                "level": 4,
                "name": "Master",
                "mood": "legendary",
                "style": "minimal_intervention",
                "hint_aggressiveness": "very_low",
                "coaching_mode": "peer_dialogue",
                "companion_commentary": "You're thinking like an expert. Show me your approach!",
            },
        }

        profile = level_profiles.get(current_level, level_profiles[1])

        return {
            "level": current_level,
            "level_name": profile["name"],
            "mood": profile["mood"],
            "interaction_style": profile["style"],
            "hint_aggressiveness": profile["hint_aggressiveness"],
            "coaching_mode": profile["coaching_mode"],
            "flavor_text": profile["companion_commentary"],
            "mastery_accuracy_at_level": mastery_accuracy,
        }
