import re
from typing import Dict, Any, List
from datetime import datetime, timedelta, UTC
from backend.services.xapi_service import XAPITracker
from backend.services.policy_variant import resolve_policy_variant, variant_thresholds
from backend.services.confidence_scoring import AdvancedConfidenceScorer
from backend.services.personalization_staleness import PersonalizationStalenessDetector
from backend.services.hint_efficacy import HintTracker

class AdaptiveLearningEngine:
    """
    Adaptive Learning Engine
    Provides dynamic difficulty adjustment, Bloom's tracking, and performance analysis.
    Consumes xAPI statements to generate real-time recommendations.
    """
    
    def __init__(self, db):
        self.db = db
        self.xapi_tracker = XAPITracker(db)
        self.cooldown_hours = 8
        self.min_signal_count = 3

    @staticmethod
    def _parse_timestamp(value: Any) -> datetime | None:
        dt = None
        if isinstance(value, datetime):
            dt = value
        elif isinstance(value, str):
            try:
                dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
            except ValueError:
                return None
        
        if dt and dt.tzinfo is None:
            # Normalize naive datetimes from MongoDB/Legacy strings to UTC aware
            return dt.replace(tzinfo=UTC)
        return dt

    @staticmethod
    def _recency_weight(index: int) -> float:
        return 0.5 ** (index / 4)

    @staticmethod
    def _weighted_mean(values: List[float], weights: List[float], default: float = 0.0) -> float:
        if not values or not weights:
            return default
        total_weight = sum(weights)
        if total_weight <= 0:
            return default
        return sum(v * w for v, w in zip(values, weights)) / total_weight

    async def _fetch_attempt_signals(self, user_id: str, scenario_id: str, length: int = 12) -> Dict[str, Any]:
        statements = await self.db.xapi_statements.find(
            {
                "actor.account.name": user_id,
                "object.id": {"$regex": f"scenarios/{scenario_id}"},
                "verb.display.en-US": {"$in": ["answered", "failed", "attempted", "requested-hint"]},
            }
        ).sort("timestamp", -1).to_list(length=length)

        answered = [s for s in statements if s.get("verb", {}).get("display", {}).get("en-US") in {"answered", "failed", "attempted"}]
        answered = answered[:length]

        if not answered:
            return {
                "statements": [],
                "weighted_accuracy": 0.5,
                "weighted_score": 50.0,
                "failure_streak": 0,
                "error_recurrence": 0,
                "hint_trajectory": 0,
                "signal_count": 0,
            }

        accuracy_values: List[float] = []
        score_values: List[float] = []
        weights: List[float] = []
        failure_streak = 0
        error_recurrence = 0
        seen_error_codes: Dict[str, int] = {}

        for idx, statement in enumerate(answered):
            result = statement.get("result", {})
            success = result.get("success")
            score = result.get("score", {}).get("scaled")
            raw_score = result.get("score", {}).get("raw")
            if score is None and isinstance(raw_score, (int, float)):
                score = float(raw_score) / 100.0
            if score is None:
                score = 1.0 if success else 0.0
            score = max(0.0, min(1.0, float(score)))

            accuracy_values.append(1.0 if bool(success) else 0.0)
            score_values.append(score)
            weights.append(self._recency_weight(idx))

            if idx < 4 and success is False:
                failure_streak += 1

            err_code = result.get("response") or result.get("extensions", {}).get("error_code")
            if err_code:
                key = str(err_code)
                seen_error_codes[key] = seen_error_codes.get(key, 0) + 1

        error_recurrence = max(seen_error_codes.values()) if seen_error_codes else 0
        hint_trajectory = sum(
            1
            for s in statements[:6]
            if s.get("verb", {}).get("display", {}).get("en-US") == "requested-hint"
        )

        return {
            "statements": statements,
            "weighted_accuracy": self._weighted_mean(accuracy_values, weights, 0.5),
            "weighted_score": self._weighted_mean(score_values, weights, 0.5) * 100.0,
            "failure_streak": failure_streak,
            "error_recurrence": error_recurrence,
            "hint_trajectory": hint_trajectory,
            "signal_count": len(answered),
        }

    async def get_difficulty_recommendation_with_rationale(self, user_id: str, scenario_id: str) -> Dict[str, Any]:
        user_doc = None
        users_collection = getattr(self.db, "users", None)
        if users_collection is not None:
            user_doc = await users_collection.find_one({"_id": user_id})
            if not user_doc:
                from bson import ObjectId
                if ObjectId.is_valid(str(user_id)):
                    user_doc = await users_collection.find_one({"_id": ObjectId(str(user_id))})
        policy_variant = resolve_policy_variant(str(user_id), user_doc if isinstance(user_doc, dict) else None)
        thresholds = variant_thresholds(policy_variant)

        signals = await self._fetch_attempt_signals(user_id=user_id, scenario_id=scenario_id)
        weighted_accuracy = signals["weighted_accuracy"]
        weighted_score = signals["weighted_score"]
        failure_streak = signals["failure_streak"]
        signal_count = signals["signal_count"]
        hint_trajectory = signals["hint_trajectory"]

        if signal_count < self.min_signal_count:
            return {
                "recommendation": "maintain",
                "reason_codes": ["insufficient_attempt_signal"],
                "confidence": 0.35,
                "supporting_metrics": {
                    "weighted_accuracy": round(weighted_accuracy, 3),
                    "weighted_score": round(weighted_score, 2),
                    "failure_streak": failure_streak,
                    "hint_trajectory": hint_trajectory,
                    "signal_count": signal_count,
                },
                "data_points": signal_count,
                "policy_variant": policy_variant,
            }

        recommendation = "maintain"
        reason_codes: List[str] = []

        if weighted_accuracy >= thresholds["increase_accuracy"] and weighted_score >= thresholds["increase_score"] and failure_streak == 0:
            recommendation = "increase"
            reason_codes.append("high_accuracy_stable")
        elif weighted_accuracy <= thresholds["decrease_accuracy"] or failure_streak >= 3:
            recommendation = "decrease"
            reason_codes.append("rapid_failures")
        else:
            reason_codes.append("performance_band_stable")

        if hint_trajectory >= 3 and recommendation == "increase":
            recommendation = "maintain"
            reason_codes.append("high_hint_pressure")

        state_doc = await self.db.adaptive_recommendations.find_one(
            {"user_id": user_id, "scenario_id": scenario_id}
        )

        now = datetime.now(UTC)
        if state_doc:
            last_changed = self._parse_timestamp(state_doc.get("last_changed_at"))
            last_recommendation = state_doc.get("recommendation", "maintain")
            if recommendation != last_recommendation:
                if last_changed and now - last_changed < timedelta(hours=self.cooldown_hours):
                    recommendation = "maintain"
                    reason_codes.append("cooldown_active")
                elif recommendation == "increase" and weighted_accuracy < thresholds["hysteresis_increase_guard"]:
                    recommendation = "maintain"
                    reason_codes.append("hysteresis_guard")
                elif recommendation == "decrease" and weighted_accuracy > thresholds["hysteresis_decrease_guard"] and failure_streak < 4:
                    recommendation = "maintain"
                    reason_codes.append("hysteresis_guard")

        signal_scores: List[float] = []
        for statement in signals.get("statements", []):
            result = statement.get("result", {}) if isinstance(statement, dict) else {}
            if result.get("score", {}).get("scaled") is not None:
                try:
                    signal_scores.append(float(result.get("score", {}).get("scaled")))
                except (TypeError, ValueError):
                    pass
            elif result.get("success") is not None:
                signal_scores.append(1.0 if bool(result.get("success")) else 0.0)

        signal_variance = AdvancedConfidenceScorer.compute_signal_variance(signal_scores)
        signal_recency_hours = AdvancedConfidenceScorer.compute_signal_recency(signals.get("statements", []))
        data_composition = AdvancedConfidenceScorer.assess_data_composition(signals.get("statements", []))

        confidence_breakdown = AdvancedConfidenceScorer.compute_comprehensive_confidence(
            signal_count=signal_count,
            signal_variance=signal_variance,
            signal_recency_hours=signal_recency_hours,
            data_composition={
                "recent": data_composition.get("recent", 0.0),
                "moderate": data_composition.get("moderate", 0.0),
                "aged": data_composition.get("aged", 0.0),
            },
            decision_type=recommendation,
        )

        staleness_info = await PersonalizationStalenessDetector.compute_profile_staleness(
            self.db, str(user_id)
        )
        confidence_penalty = PersonalizationStalenessDetector.apply_staleness_penalty(
            base_confidence=float(confidence_breakdown.get("final_confidence", 0.35)),
            staleness_info=staleness_info,
        )
        confidence = float(confidence_penalty.get("penalized_confidence", 0.35))

        if staleness_info.get("should_refresh"):
            reason_codes.append("profile_staleness_penalty")

        supporting_metrics = {
            "weighted_accuracy": round(weighted_accuracy, 3),
            "weighted_score": round(weighted_score, 2),
            "failure_streak": failure_streak,
            "error_recurrence": signals["error_recurrence"],
            "hint_trajectory": hint_trajectory,
            "signal_count": signal_count,
            "signal_variance": round(signal_variance, 4),
            "signal_recency_hours": round(signal_recency_hours, 2),
            "data_composition": {
                "recent": round(data_composition.get("recent", 0.0), 3),
                "moderate": round(data_composition.get("moderate", 0.0), 3),
                "aged": round(data_composition.get("aged", 0.0), 3),
            },
            "staleness": {
                "state": staleness_info.get("staleness_level", staleness_info.get("staleness", "unknown")),
                "profile_age_days": staleness_info.get("profile_age_days"),
                "recent_signal_count": staleness_info.get("recent_signal_count", 0),
            },
            "confidence_components": confidence_breakdown.get("components", {}),
            "confidence_penalty": {
                "original": confidence_penalty.get("original_confidence"),
                "factor": confidence_penalty.get("penalty_factor"),
                "reason": confidence_penalty.get("penalty_reason"),
            },
        }

        # The cooldown clock restarts only when the recommendation actually changes,
        # not on every evaluation (otherwise frequent evaluation blocks changes forever).
        last_changed_at = now
        if state_doc and recommendation == state_doc.get("recommendation", "maintain"):
            last_changed_at = self._parse_timestamp(state_doc.get("last_changed_at")) or now

        await self.db.adaptive_recommendations.update_one(
            {"user_id": user_id, "scenario_id": scenario_id},
            {
                "$set": {
                    "recommendation": recommendation,
                    "reason_codes": reason_codes,
                    "confidence": round(confidence, 3),
                    "supporting_metrics": supporting_metrics,
                    "last_evaluated_at": now,
                    "last_changed_at": last_changed_at,
                    "policy_variant": policy_variant,
                    "provenance": {
                        "confidence_model": "advanced_confidence_v1",
                        "staleness_model": "profile_staleness_v1",
                        "data_points": signal_count,
                    },
                }
            },
            upsert=True,
        )

        return {
            "recommendation": recommendation,
            "reason_codes": reason_codes,
            "confidence": round(confidence, 3),
            "supporting_metrics": supporting_metrics,
            "data_points": signal_count,
            "policy_variant": policy_variant,
        }

    async def get_difficulty_recommendation(self, user_id: str, scenario_id: str) -> str:
        details = await self.get_difficulty_recommendation_with_rationale(user_id, scenario_id)
        return details.get("recommendation", "maintain")

    async def get_hint_recommendation(self, user_id: str, scenario_id: str, chapter: int) -> Dict[str, Any]:
        user_doc = None
        users_collection = getattr(self.db, "users", None)
        if users_collection is not None:
            user_doc = await users_collection.find_one({"_id": user_id})
        policy_variant = resolve_policy_variant(str(user_id), user_doc if isinstance(user_doc, dict) else None)

        statements = await self.db.xapi_statements.find(
            {
                "actor.account.name": user_id,
                "object.id": {"$regex": f"scenarios/{re.escape(str(scenario_id))}/chapter/{chapter}(?:/|$)"},
                "verb.display.en-US": {"$in": ["answered", "failed", "attempted", "requested-hint"]},
            }
        ).sort("timestamp", -1).to_list(length=8)

        failures = 0
        hints = 0
        repeated_errors = 0
        seen_responses: Dict[str, int] = {}

        for statement in statements:
            verb = statement.get("verb", {}).get("display", {}).get("en-US")
            result = statement.get("result", {})
            if verb == "requested-hint":
                hints += 1
            if result.get("success") is False:
                failures += 1
                response_key = str(result.get("response") or "unknown")
                seen_responses[response_key] = seen_responses.get(response_key, 0) + 1

        if seen_responses:
            repeated_errors = max(seen_responses.values())

        if failures >= 3 or (hints >= 3 and failures >= 2):
            level = "critical"
            reasons = ["chapter_struggle_detected"]
        elif failures == 2 or hints >= 2 or repeated_errors >= 2:
            level = "high"
            reasons = ["error_recurrence"]
        elif failures == 1 or hints == 1:
            level = "medium"
            reasons = ["early_support_needed"]
        else:
            level = "low"
            reasons = ["stable_chapter_progress"]

        efficacy_stats = await HintTracker.get_hint_efficacy_statistics(self.db, str(user_id))
        efficacy_recommendation = efficacy_stats.get("recommendation")
        if efficacy_recommendation == "use_sparingly_or_none" and level in {"critical", "high"}:
            level = "medium" if level == "high" else "high"
            reasons.append("hint_efficacy_guard")
        elif efficacy_recommendation == "use_proactively" and level == "medium":
            reasons.append("high_hint_efficacy")
        elif efficacy_recommendation == "use_moderately":
            reasons.append("moderate_hint_efficacy")

        efficacy_rate = efficacy_stats.get("efficacy_rate")
        efficacy_bonus = 0.08 if isinstance(efficacy_rate, (int, float)) and efficacy_rate >= 0.70 else 0.0
        confidence = min(0.95, 0.35 + 0.1 * len(statements) + efficacy_bonus)
        return {
            "hint_level": level,
            "reason_codes": reasons,
            "confidence": round(confidence, 3),
            "supporting_metrics": {
                "failures": failures,
                "hints": hints,
                "repeated_errors": repeated_errors,
                "signal_count": len(statements),
                "hint_efficacy_rate": efficacy_rate,
                "hint_efficacy_total": efficacy_stats.get("total_hints", 0),
                "hint_efficacy_recommendation": efficacy_recommendation,
            },
            "policy_variant": policy_variant,
        }

    async def get_hint_level(self, user_id: str, scenario_id: str, chapter: int) -> str:
        details = await self.get_hint_recommendation(user_id, scenario_id, chapter)
        return details.get("hint_level", "low")

    async def calculate_success_probability(self, user_id: str, scenario_id: str) -> float:
        """
        Calculates the probability of success for a given scenario based on Bloom's mastery.
        Returns a float between 0.0 and 1.0.
        """
        mastery = await self.xapi_tracker.get_bloom_mastery(user_id)
        if not mastery:
            return 0.5 # Default probability
            
        # Average Bloom's mastery across all recorded levels
        avg_mastery = sum(mastery.values()) / len(mastery)
        
        # Apply modifier based on difficulty recommendation
        rec = await self.get_difficulty_recommendation_with_rationale(user_id, scenario_id)
        recommendation = rec.get("recommendation", "maintain")
        confidence = float(rec.get("confidence", 0.5))
        base_modifier = 0.08 if recommendation == "increase" else (-0.08 if recommendation == "decrease" else 0.0)
        modifier = base_modifier * confidence
        
        probability = avg_mastery + modifier
        return max(0.0, min(1.0, float(probability)))

    async def get_bloom_weak_areas(self, user_id: str) -> List[str]:
        """
        Identifies areas of Bloom's Taxonomy where the learner's score is below threshold.
        Returns a list of identified weak Bloom levels.
        """
        mastery = await self.xapi_tracker.get_bloom_mastery(user_id)
        if not mastery:
            return []
            
        # Identify levels where mastery is below 0.6 threshold
        weak_areas = [level for level, score in mastery.items() if score < 0.6]
        return weak_areas

    async def get_recommended_bloom_level(self, user_id: str) -> str:
        """
        Determines the next recommended Bloom level based on mastery thresholds.
        Requires 80% mastery of the current level before recommending the next.
        """
        mastery = await self.xapi_tracker.get_bloom_mastery(user_id)
        # Bloom's levels in order
        levels = ["remember", "understand", "apply", "analyze", "evaluate", "create"]
        
        for level in levels:
            # If mastery is below 80%, stay at this level
            if mastery.get(level, 0.0) < 0.8:
                return level
        
        return "create"
