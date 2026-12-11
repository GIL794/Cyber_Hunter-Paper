"""
Adaptive Decisions Tracking
Records each personalization decision and measures outcomes for causal attribution
"""

from datetime import datetime, UTC, timedelta
from statistics import mean
from typing import Dict, Any
from bson import ObjectId


class AdaptiveDecisionTracker:
    """Track personalization decisions and their measurable outcomes"""

    @staticmethod
    async def record_adaptive_decision(
        db,
        user_id: str,
        scenario_id: str,
        decision_type: str,  # "increase" | "decrease" | "maintain"
        prior_accuracy: float,
        prior_signal_count: int,
        policy_variant: str,
    ) -> Dict[str, Any]:
        """
        Record decision with traceability for later outcome correlation.
        
        Args:
            decision_type: The adaptation decision made
            prior_accuracy: User's weighted accuracy before decision
            prior_signal_count: Number of signals considered
            policy_variant: Which policy variant was active
        
        Returns:
            Recording confirmation with decision_id
        """
        try:
            user_id_obj = ObjectId(user_id)
            scenario_id_obj = ObjectId(scenario_id)
        except Exception as parse_err:
            import logging
            logger = logging.getLogger(__name__)
            logger.warning(f"Invalid ObjectId format in record_adaptive_decision - user_id: {user_id}, scenario_id: {scenario_id}: {parse_err}")
            return {"status": "invalid_ids", "error": "Invalid user_id or scenario_id format"}

        decision_event = {
            "decision_id": f"{user_id}_{scenario_id}_{datetime.now(UTC).timestamp()}",
            "user_id": user_id_obj,
            "scenario_id": scenario_id_obj,
            "decision_type": decision_type,
            "prior_accuracy": prior_accuracy,
            "prior_signal_count": prior_signal_count,
            "timestamp": datetime.now(UTC),
            "policy_variant": policy_variant,
            "status": "pending_outcome",  # → "success" | "neutral" | "regressed"
            "outcome_measured_at": None,
            "outcome_accuracy_delta": None,
        }

        result = await db.adaptive_decisions.insert_one(decision_event)

        return {
            "status": "recorded",
            "decision_id": decision_event["decision_id"],
            "inserted_id": str(result.inserted_id),
        }

    @staticmethod
    async def correlate_decision_to_outcome(
        db, user_id: str, scenario_id: str, assessment_score_delta: float
    ) -> Dict[str, Any]:
        """
        Link most recent decision to observable outcome (score improvement/regression).
        
        Args:
            assessment_score_delta: Pre-assessment to post-assessment score change
        
        Returns:
            Correlation record with outcome status
        """
        try:
            user_id_obj = ObjectId(user_id)
            scenario_id_obj = ObjectId(scenario_id)
        except Exception as parse_err:
            import logging
            logger = logging.getLogger(__name__)
            logger.warning(f"Invalid ObjectId format in correlate_decision_to_outcome - user_id: {user_id}, scenario_id: {scenario_id}: {parse_err}")
            return {"status": "invalid_ids", "error": "Invalid user_id or scenario_id format"}

        recent_decision = await db.adaptive_decisions.find_one(
            {
                "user_id": user_id_obj,
                "scenario_id": scenario_id_obj,
                "status": "pending_outcome",
                "timestamp": {"$gte": datetime.now(UTC) - timedelta(hours=2)},
            },
            sort=[("timestamp", -1)],
        )

        if not recent_decision:
            return {"status": "no_pending_decision"}

        # Classify outcome
        outcome_status = (
            "success"
            if assessment_score_delta > 5.0
            else "regressed"
            if assessment_score_delta < -5.0
            else "neutral"
        )

        update_result = await db.adaptive_decisions.update_one(
            {"decision_id": recent_decision["decision_id"]},
            {
                "$set": {
                    "outcome_measured_at": datetime.now(UTC),
                    "outcome_accuracy_delta": assessment_score_delta,
                    "status": outcome_status,
                }
            },
        )

        return {
            "status": "updated",
            "decision_id": recent_decision["decision_id"],
            "outcome_status": outcome_status,
            "score_delta": assessment_score_delta,
            "matched_count": update_result.matched_count,
        }

    @staticmethod
    async def compute_decision_effectiveness(db) -> Dict[str, Dict]:
        """
        Analyze which decision types correlate with positive outcomes.
        
        Returns effectiveness statistics per decision type (increase/decrease/maintain).
        """
        decisions = await db.adaptive_decisions.find(
            {"status": {"$in": ["success", "regressed", "neutral"]}}
        ).to_list(10000)

        by_decision_type = {}

        for decision in decisions:
            dt = decision.get("decision_type")
            if dt not in by_decision_type:
                by_decision_type[dt] = {
                    "success": 0,
                    "neutral": 0,
                    "regressed": 0,
                    "total": 0,
                    "deltas": [],
                }

            status = decision.get("status")
            by_decision_type[dt][status] += 1
            by_decision_type[dt]["total"] += 1
            by_decision_type[dt]["deltas"].append(decision.get("outcome_accuracy_delta", 0))

        # Compute effectiveness per decision type
        attribution = {}
        for dt, stats in by_decision_type.items():
            attribution[dt] = {
                "success_rate": round(stats["success"] / max(1, stats["total"]), 3),
                "regression_rate": round(stats["regressed"] / max(1, stats["total"]), 3),
                "avg_score_delta": round(mean(stats["deltas"]), 3),
                "sample_size": stats["total"],
                "effectiveness_score": round(
                    (stats["success"] - stats["regressed"]) / max(1, stats["total"]), 3
                ),
            }

        # Global stats
        total_decisions = len(decisions)
        total_successes = sum(s["success"] for s in by_decision_type.values())
        total_regressions = sum(s["regressed"] for s in by_decision_type.values())

        return {
            "global_stats": {
                "total_decisions_measured": total_decisions,
                "success_count": total_successes,
                "regression_count": total_regressions,
                "global_effectiveness": round(
                    (total_successes - total_regressions) / max(1, total_decisions), 3
                ),
                "by_decision_type": attribution,
            },
            "table": attribution,
        }

    @staticmethod
    async def compute_learning_velocity(
        db, user_id: str, scenario_id: str, session_id: str
    ) -> Dict[str, Any]:
        """
        Measure learning momentum: is accuracy improving or declining within a session?
        
        Returns velocity (positive=improving, negative=declining) and phase classification.
        """
        try:
            user_id_str = str(user_id)
            scenario_id_str = str(scenario_id)
        except Exception:
            return {"velocity": 0.0, "trend": "error", "phase": "unknown"}

        statements = (
            await db.xapi_statements.find(
                {
                    "actor.account.name": user_id_str,
                    "object.id": {"$regex": f"scenarios/{scenario_id_str}"},
                    "context.registration": session_id,  # Same session only
                }
            )
            .sort("timestamp", 1)
            .to_list(50)
        )

        if len(statements) < 4:
            return {
                "velocity": 0.0,
                "trend": "insufficient_data",
                "phase": "early",
                "statement_count": len(statements),
            }

        # Split session into 3 phases: early (first 30%), mid, late
        early_cutoff = len(statements) // 3
        mid_cutoff = 2 * len(statements) // 3

        phases = {
            "early": statements[:early_cutoff],
            "mid": statements[early_cutoff:mid_cutoff],
            "late": statements[mid_cutoff:],
        }

        accuracies = {phase: [] for phase in phases}

        for phase_name, phase_statements in phases.items():
            for stmt in phase_statements:
                success = stmt.get("result", {}).get("success")
                if success is not None:
                    accuracies[phase_name].append(1.0 if success else 0.0)

        early_acc = mean(accuracies["early"]) if accuracies["early"] else 0.5
        late_acc = mean(accuracies["late"]) if accuracies["late"] else 0.5

        velocity = late_acc - early_acc  # Range: -1.0 to +1.0

        trend = (
            "improving" if velocity > 0.15 else "declining" if velocity < -0.15 else "stable"
        )

        return {
            "velocity": round(velocity, 3),
            "trend": trend,
            "early_accuracy": round(early_acc, 3),
            "mid_accuracy": round(
                mean(accuracies["mid"]) if accuracies["mid"] else 0.5, 3
            ),
            "late_accuracy": round(late_acc, 3),
            "statement_count": len(statements),
            "velocity_phase": (
                "fatigue" if velocity < -0.20 else "accelerating" if velocity > 0.20 else "steady"
            ),
        }
