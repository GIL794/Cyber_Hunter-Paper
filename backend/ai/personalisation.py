"""Personalisation Engine for adaptive learner-state inference and attribution."""

from typing import Dict, List, Any, Optional
import logging
from datetime import datetime, timedelta, UTC
from bson import ObjectId
from backend.services.policy_variant import resolve_policy_variant

logger = logging.getLogger(__name__)


class PersonalisationEngine:
    """Personalisation engine with recency-weighted learner-state updates."""

    def __init__(self):
        self.min_data_points = 3
        self.recency_half_life_days = 10

    @staticmethod
    def _parse_dt(value: Any) -> Optional[datetime]:
        if isinstance(value, str):
            try:
                value = datetime.fromisoformat(value.replace("Z", "+00:00"))
            except ValueError:
                return None
        if not isinstance(value, datetime):
            return None
        if value.tzinfo is None:
            # MongoDB returns naive UTC datetimes unless timezone decoding is enabled.
            return value.replace(tzinfo=UTC)
        return value

    def _build_signal_provenance(self, source: str, confidence: float, data_points: int) -> Dict[str, Dict[str, Any]]:
        confidence_clamped = max(0.0, min(1.0, float(confidence)))
        return {
            "decision_style": {"source": source, "confidence": confidence_clamped, "data_points": data_points},
            "tactical_depth": {"source": source, "confidence": confidence_clamped, "data_points": data_points},
            "risk_profile": {"source": source, "confidence": confidence_clamped, "data_points": data_points},
            "perseverance": {"source": source, "confidence": confidence_clamped, "data_points": data_points},
            "learning_style": {"source": source, "confidence": confidence_clamped, "data_points": data_points},
            "preferred_difficulty": {"source": source, "confidence": confidence_clamped, "data_points": data_points},
            "preferred_types": {"source": source, "confidence": confidence_clamped, "data_points": data_points},
            "strength_areas": {"source": source, "confidence": confidence_clamped, "data_points": data_points},
            "improvement_areas": {"source": source, "confidence": confidence_clamped, "data_points": data_points},
        }

    def _default_reaction_insights(self, familiarity_level: Optional[str] = None) -> Dict[str, Any]:
        style_by_familiarity = {
            "beginner": ("guided", "beginner", "visual"),
            "intermediate": ("balanced", "intermediate", "reading"),
            "advanced": ("analytical", "advanced", "kinesthetic"),
        }
        decision_style, preferred_difficulty, learning_style = style_by_familiarity.get(
            familiarity_level,
            ("balanced", "beginner", "visual"),
        )
        return {
            "preferred_difficulty": preferred_difficulty,
            "preferred_types": ["phishing"],
            "learning_pace": "average",
            "strength_areas": ["baseline_orientation"],
            "improvement_areas": ["applied_accuracy"],
            "engagement_pattern": "casual",
            "optimal_session_length": 10,
            "next_recommended_difficulty": "intermediate" if preferred_difficulty == "beginner" else preferred_difficulty,
            "decision_patterns": {
                "risk_taking": "balanced",
                "analysis_depth": "medium",
                "decision_accuracy": 0.5,
                "preferred_decision_speed": "average",
            },
            "reaction_behavior": {
                "response_speed": "average",
                "accuracy_focus": True,
                "hint_usage_rate": 0.0,
                "persistence_level": "medium",
            },
            "inferred_learning_style": learning_style,
            "adaptive_difficulty_preference": preferred_difficulty,
            "engagement_momentum": "building",
            "preferred_decision_style": decision_style,
            "decision_style": decision_style,
            "tactical_depth": "medium",
            "risk_profile": "balanced",
            "perseverance": "medium",
            "reason_codes": ["cold_start_prior"],
            "supporting_metrics": {
                "weighted_accuracy": 0.5,
                "weighted_hints": 0.0,
                "weighted_duration_minutes": 10.0,
                "completion_count": 0,
                "completion_rate": 0.0,
            },
            "last_updated": datetime.now(UTC).isoformat(),
            "signal_provenance": self._build_signal_provenance("default", 0.25, 0),
            "confidence": 0.25,
            "data_points": 0,
            "data_state": "insufficient_data",
            "data_point_provenance": ["onboarding_profile" if familiarity_level else "default"],
        }

    def _recency_weight(self, item: Dict[str, Any], now: datetime) -> float:
        timestamp = self._parse_dt(item.get("updated_at")) or self._parse_dt(item.get("created_at"))
        if not timestamp:
            return 1.0
        days_ago = max(0.0, (now - timestamp).total_seconds() / 86400)
        return 0.5 ** (days_ago / self.recency_half_life_days)

    def _weighted_mean(self, values: List[float], weights: List[float], default: float = 0.0) -> float:
        if not values or not weights:
            return default
        total_weight = sum(weights)
        if total_weight <= 0:
            return default
        return sum(v * w for v, w in zip(values, weights)) / total_weight

    def _compute_strength_and_improvement_areas(
        self,
        weighted_accuracy: float,
        weighted_hints: float,
        weighted_duration: float,
        completion_rate: float,
    ) -> tuple[list[str], list[str]]:
        strengths: List[str] = []
        improvements: List[str] = []

        if weighted_accuracy >= 0.8:
            strengths.append("threat_analysis")
        else:
            improvements.append("decision_accuracy")

        if weighted_hints <= 0.75:
            strengths.append("independent_problem_solving")
        else:
            improvements.append("hint_dependency")

        if weighted_duration <= 18:
            strengths.append("response_efficiency")
        elif weighted_duration >= 30:
            improvements.append("time_management")

        if completion_rate >= 0.8:
            strengths.append("mission_follow_through")
        else:
            improvements.append("completion_consistency")

        if not strengths:
            strengths = ["foundational_engagement"]
        if not improvements:
            improvements = ["advanced_mastery"]

        return strengths, improvements

    def _infer_preferred_types(self, completed: List[Dict[str, Any]], weights: List[float]) -> List[str]:
        weighted_types: Dict[str, float] = {}
        for idx, progress in enumerate(completed):
            scenario_type = (
                progress.get("scenario_type")
                or progress.get("type")
                or progress.get("topic")
                or progress.get("scenario_topic")
            )
            if not scenario_type:
                continue
            key = str(scenario_type).strip().lower()
            weighted_types[key] = weighted_types.get(key, 0.0) + weights[idx]

        if not weighted_types:
            return ["general_cyber_ops"]

        sorted_types = sorted(weighted_types.items(), key=lambda x: x[1], reverse=True)
        return [item[0] for item in sorted_types[:3]]

    def _analyze_decision_patterns(
        self,
        progress_history: List[Dict[str, Any]],
        recent_decisions: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        all_decisions: List[Dict[str, Any]] = []
        for progress in progress_history:
            all_decisions.extend(progress.get("decisions_made", []))
        if recent_decisions:
            all_decisions.extend(recent_decisions)

        if not all_decisions:
            return {
                "risk_taking": "balanced",
                "analysis_depth": "medium",
                "decision_accuracy": 0.5,
                "preferred_decision_speed": "average",
            }

        correct = sum(1 for d in all_decisions if d.get("is_correct") is True or d.get("points_awarded", 0) > 0)
        total = len(all_decisions)
        accuracy_rate = correct / total if total else 0.5
        avg_points = sum(float(d.get("points_awarded", 0) or 0) for d in all_decisions) / total if total else 0.0

        if accuracy_rate > 0.8 and avg_points > 12:
            risk_level = "cautious"
        elif accuracy_rate < 0.55:
            risk_level = "aggressive"
        else:
            risk_level = "balanced"

        return {
            "risk_taking": risk_level,
            "analysis_depth": "deep" if accuracy_rate > 0.75 else "medium" if accuracy_rate > 0.55 else "shallow",
            "decision_accuracy": accuracy_rate,
            "preferred_decision_speed": self._analyze_decision_speed(all_decisions),
        }

    def _analyze_decision_speed(self, decisions: List[Dict[str, Any]]) -> str:
        timestamps: List[datetime] = []
        for decision in decisions:
            parsed = self._parse_dt(decision.get("timestamp") or decision.get("recorded_at"))
            if parsed:
                timestamps.append(parsed)

        if len(timestamps) < 2:
            return "average"

        timestamps.sort()
        time_diffs = [(timestamps[i + 1] - timestamps[i]).total_seconds() for i in range(len(timestamps) - 1)]
        positive_diffs = [diff for diff in time_diffs if diff > 0]
        if not positive_diffs:
            return "average"

        avg_time = sum(positive_diffs) / len(positive_diffs)
        if avg_time < 15:
            return "fast"
        if avg_time > 60:
            return "slow"
        return "average"

    def _analyze_reaction_behavior(self, completed: List[Dict[str, Any]], weights: List[float]) -> Dict[str, Any]:
        if not completed:
            return {
                "response_speed": "average",
                "accuracy_focus": True,
                "hint_usage_rate": 0.0,
                "persistence_level": "medium",
            }

        hint_values = [float(item.get("hints_used", 0) or 0) for item in completed]
        duration_values = [float(item.get("performance_metrics", {}).get("total_duration", 20) or 20) for item in completed]

        weighted_hints = self._weighted_mean(hint_values, weights, 0.0)
        weighted_duration = self._weighted_mean(duration_values, weights, 20.0)

        return {
            "response_speed": "fast" if weighted_duration < 15 else "slow" if weighted_duration > 30 else "average",
            "accuracy_focus": weighted_hints < 1.0,
            "hint_usage_rate": round(weighted_hints, 3),
            "persistence_level": "high" if weighted_hints < 0.5 else "medium" if weighted_hints < 1.5 else "low",
        }

    def _infer_learning_style_from_reactions(self, completed: List[Dict[str, Any]], weights: List[float]) -> str:
        if not completed:
            return "visual"

        evidence_counts = [float(len(item.get("evidence_collected", []))) for item in completed]
        decision_counts = [float(len(item.get("decisions_made", []))) for item in completed]

        weighted_evidence = self._weighted_mean(evidence_counts, weights, 0.0)
        weighted_decisions = self._weighted_mean(decision_counts, weights, 0.0)

        if weighted_evidence > 3 and weighted_decisions > 4:
            return "kinesthetic"
        if weighted_decisions > 5:
            return "reading"
        return "visual"

    def _calculate_adaptive_difficulty(self, weighted_score: float, weighted_accuracy: float, prior: Optional[str]) -> str:
        if weighted_score >= 88 and weighted_accuracy >= 0.82:
            return "advanced"
        if weighted_score >= 72 and weighted_accuracy >= 0.65:
            return "intermediate"
        if prior in {"intermediate", "advanced"} and weighted_accuracy >= 0.58:
            return "intermediate"
        return "beginner"

    def _calculate_engagement_momentum(self, progress_history: List[Dict[str, Any]]) -> str:
        if not progress_history:
            return "building"

        now = datetime.now(UTC)
        recent = 0
        for item in progress_history:
            timestamp = self._parse_dt(item.get("updated_at")) or self._parse_dt(item.get("created_at"))
            if timestamp and (now - timestamp) <= timedelta(days=3):
                recent += 1

        if recent >= 5:
            return "accelerating"
        if recent >= 2:
            return "steady"
        return "declining"

    def _identify_decision_style(self, progress_history: List[Dict[str, Any]]) -> str:
        completed = [p for p in progress_history if p.get("status") == "completed"]
        if not completed:
            return "balanced"

        accuracy = sum(float(p.get("performance_metrics", {}).get("accuracy_score", 0.5) or 0.5) for p in completed) / len(completed)
        duration = sum(float(p.get("performance_metrics", {}).get("total_duration", 20) or 20) for p in completed) / len(completed)

        if accuracy > 0.85 and duration > 25:
            return "analytical"
        if accuracy > 0.75 and duration < 15:
            return "intuitive"
        if accuracy < 0.6 and duration < 12:
            return "impulsive"
        return "balanced"

    def _build_profile_state(self, insights: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "preferred_difficulty": insights.get("preferred_difficulty", "beginner"),
            "learning_style": insights.get("inferred_learning_style", "visual"),
            "decision_style": insights.get("decision_style", "balanced"),
            "risk_profile": insights.get("risk_profile", "balanced"),
            "tactical_depth": insights.get("tactical_depth", "medium"),
            "perseverance": insights.get("perseverance", "medium"),
            "strength_areas": insights.get("strength_areas", ["foundational_engagement"]),
            "improvement_areas": insights.get("improvement_areas", ["advanced_mastery"]),
            "preferred_types": insights.get("preferred_types", ["general_cyber_ops"]),
            "confidence": round(float(insights.get("confidence", 0.25)), 3),
            "signal_provenance": insights.get("signal_provenance", self._build_signal_provenance("default", 0.25, 0)),
            "data_points": int(insights.get("data_points", 0)),
            "reason_codes": insights.get("reason_codes", ["cold_start_prior"]),
            "last_updated": datetime.now(UTC).isoformat(),
        }

    def analyze_user_reactions(
        self,
        progress_history: List[Dict[str, Any]],
        recent_decisions: Optional[List[Dict[str, Any]]] = None,
        onboarding_profile: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        familiarity = (onboarding_profile or {}).get("familiarity_level") if isinstance(onboarding_profile, dict) else None

        if not progress_history:
            return self._default_reaction_insights(familiarity)

        completed = [p for p in progress_history if p.get("status") == "completed"]
        if not completed:
            return self._default_reaction_insights(familiarity)

        now = datetime.now(UTC)
        weights = [self._recency_weight(item, now) for item in completed]

        accuracy_values = [float(item.get("performance_metrics", {}).get("accuracy_score", 0.5) or 0.5) for item in completed]
        score_values = [float(item.get("scoring", {}).get("final_score", 0) or 0) for item in completed]
        hint_values = [float(item.get("hints_used", 0) or 0) for item in completed]
        duration_values = [float(item.get("performance_metrics", {}).get("total_duration", 20) or 20) for item in completed]

        weighted_accuracy = self._weighted_mean(accuracy_values, weights, 0.5)
        weighted_score = self._weighted_mean(score_values, weights, 0.0)
        weighted_hints = self._weighted_mean(hint_values, weights, 0.0)
        weighted_duration = self._weighted_mean(duration_values, weights, 20.0)

        completed_count = len(completed)
        completion_rate = completed_count / max(1, len(progress_history))
        data_state = "sufficient_data" if completed_count >= self.min_data_points else "insufficient_data"
        confidence = min(0.95, 0.3 + 0.12 * completed_count + 0.08 * min(1.0, completion_rate))

        decision_patterns = self._analyze_decision_patterns(progress_history, recent_decisions)
        reaction_behavior = self._analyze_reaction_behavior(completed, weights)
        learning_style = self._infer_learning_style_from_reactions(completed, weights)
        decision_style = self._identify_decision_style(progress_history)

        preferred_difficulty = self._calculate_adaptive_difficulty(
            weighted_score=weighted_score,
            weighted_accuracy=weighted_accuracy,
            prior=familiarity,
        )

        preferred_types = self._infer_preferred_types(completed, weights)
        strength_areas, improvement_areas = self._compute_strength_and_improvement_areas(
            weighted_accuracy=weighted_accuracy,
            weighted_hints=weighted_hints,
            weighted_duration=weighted_duration,
            completion_rate=completion_rate,
        )

        reason_codes = []
        if weighted_accuracy >= 0.8 and weighted_hints <= 1.0:
            reason_codes.append("high_accuracy_low_hints")
        if weighted_accuracy < 0.55:
            reason_codes.append("low_accuracy_support_needed")
        if completion_rate < 0.8:
            reason_codes.append("completion_dropoff")
        if weighted_duration > 30:
            reason_codes.append("slow_progress_high_duration")
        if not reason_codes:
            reason_codes.append("stable_progress_signal")

        supporting_metrics = {
            "weighted_accuracy": round(weighted_accuracy, 3),
            "weighted_score": round(weighted_score, 2),
            "weighted_hints": round(weighted_hints, 3),
            "weighted_duration_minutes": round(weighted_duration, 2),
            "completion_count": completed_count,
            "completion_rate": round(completion_rate, 3),
        }

        return {
            "preferred_difficulty": preferred_difficulty,
            "preferred_types": preferred_types,
            "learning_pace": reaction_behavior.get("response_speed", "average"),
            "strength_areas": strength_areas,
            "improvement_areas": improvement_areas,
            "engagement_pattern": "regular" if len(progress_history) >= 5 else "casual",
            "optimal_session_length": 15 if weighted_duration < 20 else 20,
            "next_recommended_difficulty": (
                "intermediate"
                if preferred_difficulty == "beginner"
                else "advanced"
                if preferred_difficulty == "intermediate"
                else "advanced"
            ),
            "decision_patterns": decision_patterns,
            "reaction_behavior": reaction_behavior,
            "inferred_learning_style": learning_style,
            "adaptive_difficulty_preference": preferred_difficulty,
            "engagement_momentum": self._calculate_engagement_momentum(progress_history),
            "preferred_decision_style": decision_style,
            "decision_style": decision_style,
            "tactical_depth": decision_patterns.get("analysis_depth", "medium"),
            "risk_profile": decision_patterns.get("risk_taking", "balanced"),
            "perseverance": reaction_behavior.get("persistence_level", "medium"),
            "reason_codes": reason_codes,
            "supporting_metrics": supporting_metrics,
            "last_updated": datetime.now(UTC).isoformat(),
            "signal_provenance": self._build_signal_provenance("inferred", confidence, completed_count),
            "confidence": round(confidence, 3),
            "data_points": completed_count,
            "data_state": data_state,
            "data_point_provenance": [
                "user_progress.completed",
                "user_progress.decisions",
                "user_progress.performance_metrics",
                "onboarding_profile" if familiarity else "none",
            ],
        }

    async def update_personalization_from_completion(
        self,
        user_id: str,
        completion_data: Dict[str, Any],
        db,
    ) -> Dict[str, Any]:
        if not ObjectId.is_valid(user_id):
            raise ValueError("Invalid user_id for personalization update")

        user_oid = ObjectId(user_id)
        progress_history = await db.user_progress.find({"user_id": user_oid}).to_list(100)
        user_doc = await db.users.find_one({"_id": user_oid}, {"profile": 1, "ai_personalization": 1})
        onboarding_profile = user_doc.get("profile", {}) if isinstance(user_doc, dict) else {}
        policy_variant = resolve_policy_variant(user_id, user_doc if isinstance(user_doc, dict) else None)

        reaction_insights = self.analyze_user_reactions(
            progress_history=progress_history,
            recent_decisions=completion_data.get("decisions", []) if isinstance(completion_data, dict) else None,
            onboarding_profile=onboarding_profile,
        )

        profile_state = self._build_profile_state(reaction_insights)
        now = datetime.now(UTC)

        adaptation_event = {
            "timestamp": now.isoformat(),
            "scenario_id": completion_data.get("scenario_id") if isinstance(completion_data, dict) else None,
            "reason_codes": reaction_insights.get("reason_codes", []),
            "supporting_metrics": reaction_insights.get("supporting_metrics", {}),
            "confidence": reaction_insights.get("confidence", 0.25),
            "data_points": reaction_insights.get("data_points", 0),
            "signal_provenance": reaction_insights.get("signal_provenance", {}),
            "recommended_difficulty": reaction_insights.get("preferred_difficulty", "beginner"),
            "preferred_types": reaction_insights.get("preferred_types", ["general_cyber_ops"]),
            "policy_variant": policy_variant,
        }

        await db.users.update_one(
            {"_id": user_oid},
            {
                "$set": {
                    "ai_personalization.profile_state": profile_state,
                    "ai_personalization.engagement_patterns": reaction_insights,
                    "ai_personalization.learning_style": profile_state.get("learning_style", "visual"),
                    "ai_personalization.last_recommendation": {
                        "reason_codes": reaction_insights.get("reason_codes", []),
                        "confidence": reaction_insights.get("confidence", 0.25),
                        "supporting_metrics": reaction_insights.get("supporting_metrics", {}),
                        "data_points": reaction_insights.get("data_points", 0),
                    },
                    "ai_personalization.policy_variant": policy_variant,
                    "ai_personalization.last_updated": now,
                },
                "$push": {
                    "ai_personalization.adaptation_events": {
                        "$each": [adaptation_event],
                        "$slice": -50,
                    }
                },
            },
        )

        return {
            **reaction_insights,
            "profile_state": profile_state,
            "adaptation_event": adaptation_event,
        }


personalisation_engine = PersonalisationEngine()