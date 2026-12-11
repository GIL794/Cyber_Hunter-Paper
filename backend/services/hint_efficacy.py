"""
Hint Efficacy Tracking Service
Measures whether hints actually lead to correct answers (productive learning vs wasted hints)
"""

from datetime import datetime, UTC
from statistics import mean
from typing import Dict, Any, Optional
from bson import ObjectId


class HintTracker:
    """Track hint delivery, effectiveness, and learning impact"""

    @staticmethod
    async def record_hint_delivered(
        db,
        user_id: str,
        scenario_id: str,
        chapter: int,
        hint_id: str,
        hint_type: str,
    ) -> Dict[str, Any]:
        """
        Record hint delivery with expectation of follow-up correctness.
        
        Args:
            hint_type: "coaching" | "direct" | "scaffolding" | "metacognitive"
        
        Returns:
            Hint event record
        """
        try:
            user_id_obj = ObjectId(user_id)
            scenario_id_obj = ObjectId(scenario_id)
        except Exception:
            return {"status": "invalid_ids"}

        hint_event = {
            "hint_id": hint_id,
            "user_id": user_id_obj,
            "scenario_id": scenario_id_obj,
            "chapter": chapter,
            "hint_type": hint_type,
            "delivered_at": datetime.now(UTC),
            "post_hint_result": None,  # Will be filled after user attempts next decision
            "post_hint_latency_seconds": None,
            "efficacy": None,  # Will be "effective" | "ineffective" | "neutral"
        }

        result = await db.hint_events.insert_one(hint_event)

        return {
            "status": "recorded",
            "hint_id": hint_id,
            "inserted_id": str(result.inserted_id),
        }

    @staticmethod
    async def record_post_hint_attempt(
        db, hint_id: str, was_correct: bool, latency_seconds: float
    ) -> Dict[str, Any]:
        """
        Record user action following hint; determine if hint was effective.
        
        Efficacy: was the user correct within reasonable time of receiving hint?
        """
        hint_event = await db.hint_events.find_one({"hint_id": hint_id})

        if not hint_event:
            return {"status": "hint_not_found", "hint_id": hint_id}

        # Efficacy determination: correct answer within 2 minutes?
        if was_correct and latency_seconds < 120:
            efficacy = "effective"
        elif not was_correct and latency_seconds < 120:
            efficacy = "ineffective"
        else:
            efficacy = "neutral"  # Took too long or other circumstance

        update_result = await db.hint_events.update_one(
            {"hint_id": hint_id},
            {
                "$set": {
                    "post_hint_result": was_correct,
                    "post_hint_latency_seconds": latency_seconds,
                    "efficacy": efficacy,
                    "recorded_at": datetime.now(UTC),
                }
            },
        )

        return {
            "status": "updated",
            "hint_id": hint_id,
            "efficacy": efficacy,
            "matched_count": update_result.matched_count,
        }

    @staticmethod
    async def get_hint_efficacy_statistics(
        db, user_id: str, hint_type: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Compute hint efficacy rates by type; used to gate future hint delivery.
        
        Returns efficacy statistics and recommendation for hint strategy.
        """
        try:
            user_id_obj = ObjectId(user_id)
        except Exception:
            return {
                "efficacy_rate": None,
                "effective_count": 0,
                "total_hints": 0,
                "recommendation": "unknown_user",
            }

        query = {"user_id": user_id_obj, "efficacy": {"$ne": None}}
        if hint_type:
            query["hint_type"] = hint_type

        hints = await db.hint_events.find(query).to_list(500)

        if not hints:
            return {
                "efficacy_rate": None,
                "effective_count": 0,
                "total_hints": 0,
                "recommendation": "use_sparingly",
                "hint_type": hint_type,
            }

        effective = len([h for h in hints if h.get("efficacy") == "effective"])
        ineffective = len([h for h in hints if h.get("efficacy") == "ineffective"])
        total = len(hints)

        efficacy_rate = effective / total if total > 0 else 0.0

        # Recommendation based on efficacy
        if efficacy_rate >= 0.70:
            recommendation = "use_proactively"
        elif efficacy_rate >= 0.50:
            recommendation = "use_moderately"
        else:
            recommendation = "use_sparingly_or_none"

        # Average latency for effective hints
        effective_hints = [h for h in hints if h.get("efficacy") == "effective"]
        avg_latency = (
            mean([h.get("post_hint_latency_seconds", 0) for h in effective_hints])
            if effective_hints
            else None
        )

        return {
            "efficacy_rate": round(efficacy_rate, 3),
            "effective_count": effective,
            "ineffective_count": ineffective,
            "total_hints": total,
            "recommendation": recommendation,
            "hint_type": hint_type,
            "avg_latency_effective_seconds": round(avg_latency, 1) if avg_latency else None,
        }

    @staticmethod
    async def get_hint_efficacy_by_type(db, user_id: str) -> Dict[str, Dict]:
        """Get efficacy statistics broken down by hint type"""
        hint_types = ["coaching", "direct", "scaffolding", "metacognitive"]
        efficacy_by_type = {}

        for htype in hint_types:
            stats = await HintTracker.get_hint_efficacy_statistics(db, user_id, hint_type=htype)
            efficacy_by_type[htype] = stats

        return efficacy_by_type

    @staticmethod
    async def compute_hint_accuracy_dynamics_gate(db) -> Dict[str, Any]:
        """
        Validate hint-accuracy dynamics gate (≥70% accuracy while reducing hints).
        
        Gate passes if users show:
        1. ≥70% accuracy maintained as hints decrease
        2. Positive efficacy rate per user cohort
        3. Evidence of learning (accuracy improving, hints decreasing over time)
        """
        hint_events = await db.hint_events.find({"efficacy": {"$ne": None}}).to_list(5000)

        if not hint_events:
            gate_passed = False
            return {
                "gate": "hint_accuracy_dynamics",
                "target": 70.0,
                "value": None,
                "pass": gate_passed,
                "reason": "no_hint_data",
            }

        # Segment by user timeline: first half vs second half
        users_with_hints = {}
        for event in hint_events:
            uid = str(event.get("user_id"))
            users_with_hints.setdefault(uid, []).append(event)

        improving = 0
        total_users = 0

        for uid, events in users_with_hints.items():
            if len(events) < 4:
                continue

            midpoint = len(events) // 2
            first_half = events[:midpoint]
            second_half = events[midpoint:]

            first_efficacy = mean([1.0 if e["efficacy"] == "effective" else 0.0 for e in first_half])
            second_efficacy = mean(
                [1.0 if e["efficacy"] == "effective" else 0.0 for e in second_half]
            )

            # Improvement: second half has better efficacy (less wasted hints)
            if second_efficacy >= 0.70 and second_efficacy >= first_efficacy:
                improving += 1

            total_users += 1

        gate_pass_rate = (improving / max(1, total_users)) * 100.0 if total_users > 0 else 0.0

        all_efficacy_rates = [
            len([e for e in hints if e["efficacy"] == "effective"]) / len(hints)
            for hints in users_with_hints.values()
            if hints
        ]

        return {
            "gate": "hint_accuracy_dynamics",
            "target": 70.0,
            "value": round(gate_pass_rate, 2),
            "pass": gate_pass_rate >= 70.0,
            "users_improving": improving,
            "total_users_with_hints": total_users,
            "mean_efficacy_rate": round(mean(all_efficacy_rates), 3) if all_efficacy_rates else None,
            "efficacy_distribution": {
                "high": len([r for r in all_efficacy_rates if r >= 0.70]),
                "moderate": len([r for r in all_efficacy_rates if 0.50 <= r < 0.70]),
                "low": len([r for r in all_efficacy_rates if r < 0.50]),
            },
            "total_hints_measured": len(hint_events),
        }
