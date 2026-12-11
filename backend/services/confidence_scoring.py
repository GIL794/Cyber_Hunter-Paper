"""
Advanced Confidence Scoring Framework
Computes recommendation confidence with data quality indicators: quantity, variance, recency, composition
"""

from datetime import datetime, UTC
from statistics import mean, stdev
from typing import Dict, List, Any


class AdvancedConfidenceScorer:
    """Compute recommendation confidence incorporating data quality dimensions"""

    @staticmethod
    def compute_comprehensive_confidence(
        signal_count: int,
        signal_variance: float,
        signal_recency_hours: float,
        data_composition: Dict[str, float],  # e.g., {"recent": 0.7, "moderate": 0.2, "aged": 0.1}
        decision_type: str,  # "increase" | "decrease" | "maintain" | "hint_critical"
    ) -> Dict[str, Any]:
        """
        Multi-dimensional confidence scorer.

        Factors:
        1. Signal quantity: more data = higher confidence (diminishing returns after n=12)
        2. Signal variance: low variance = higher confidence (consistent behavior signals stability)
        3. Signal recency: fresh signals = higher confidence (exponential decay, half-life 72h)
        4. Data composition: recent data weighted > aged data (inferred vs observed tradeoff)
        5. Decision complexity: some decisions inherently more uncertain

        Returns:
            Dict with final_confidence, component breakdown, and rationale
        """

        # Factor 1: Quantity confidence (0.0 - 1.0)
        # More data is better, but saturates at 12 signals (law of diminishing returns)
        quantity_confidence = min(1.0, signal_count / 12.0)

        # Factor 2: Variance confidence (0.0 - 1.0)
        # Low variance = consistent behavior = high confidence
        # High variance = noisy/uncertain behavior = low confidence
        if signal_variance < 0.10:
            variance_confidence = 0.95
        elif signal_variance < 0.20:
            variance_confidence = 0.80
        elif signal_variance < 0.35:
            variance_confidence = 0.60
        else:
            variance_confidence = 0.35

        # Factor 3: Recency confidence (0.0 - 1.0)
        # Exponential decay: half-life at 72 hours
        # 0 hours → 1.0, 72 hours → 0.5, 144 hours → 0.25, etc
        recency_factor = 0.5 ** (signal_recency_hours / 72.0)
        recency_confidence = max(0.2, recency_factor)  # Floor: >2 week old data gets credit

        # Factor 4: Composition confidence (0.0 - 1.0)
        # Prefer recent data heavily in confidence calculation
        composition_confidence = (
            data_composition.get("recent", 0.0) * 1.0
            + data_composition.get("moderate", 0.0) * 0.6
            + data_composition.get("aged", 0.0) * 0.2
        )

        # Factor 5: Decision complexity adjustment
        # Some decisions are inherently riskier or have lower base confidence
        complexity_adjustments = {
            "increase": -0.05,      # Increasing difficulty is pedagogically riskier
            "decrease": 0.05,       # Decreasing difficulty is safer
            "maintain": 0.0,        # Maintaining is neutral
            "hint_critical": -0.10, # Critical hint decisions are highest risk
        }
        complexity_adj = complexity_adjustments.get(decision_type, 0.0)

        # Composite: weighted average with pedagogical safety bias
        composite = (
            0.25 * quantity_confidence
            + 0.25 * variance_confidence
            + 0.20 * recency_confidence
            + 0.20 * composition_confidence
            + 0.10 * complexity_adj
        )

        # Apply non-linear scaling for pedagogical safety
        # (safer to be conservative on confidence for learning decisions)
        final_confidence = max(0.2, min(0.95, composite))

        return {
            "final_confidence": round(final_confidence, 3),
            "components": {
                "quantity": round(quantity_confidence, 3),
                "variance": round(variance_confidence, 3),
                "recency": round(recency_confidence, 3),
                "composition": round(composition_confidence, 3),
                "complexity_adj": round(complexity_adj, 3),
            },
            "rationale": (
                f"Confidence breakdown: "
                f"quantity({round(quantity_confidence, 3)})×0.25 + "
                f"variance({round(variance_confidence, 3)})×0.25 + "
                f"recency({round(recency_confidence, 3)})×0.20 + "
                f"composition({round(composition_confidence, 3)})×0.20 + "
                f"complexity({round(complexity_adj, 3)})×0.10 = {round(final_confidence, 3)}"
            ),
            "interpretation": (
                "high_confidence" if final_confidence >= 0.75
                else "moderate_confidence" if final_confidence >= 0.50
                else "low_confidence"
            ),
        }

    @staticmethod
    def assess_data_composition(
        signals: List[Dict[str, Any]], recency_decay_hours: float = 168
    ) -> Dict[str, Any]:
        """
        Segment signals by age and compute composition weights.

        Recent: <7 days
        Moderate: 7-21 days
        Aged: >21 days
        """
        now = datetime.now(UTC)
        recent = []
        moderate = []
        aged = []


        for signal in signals:
            ts = signal.get("timestamp")
            if isinstance(ts, str):
                try:
                    ts = datetime.fromisoformat(ts.replace("Z", "+00:00"))
                except (ValueError, AttributeError):
                    ts = None
            # If ts is a datetime but offset-naive, localize to UTC
            if isinstance(ts, datetime) and ts.tzinfo is None:
                ts = ts.replace(tzinfo=UTC)

            if not ts:
                aged.append(signal)
                continue

            age_hours = (now - ts).total_seconds() / 3600.0

            if age_hours < 168:  # <7 days
                recent.append(signal)
            elif age_hours < 504:  # <21 days
                moderate.append(signal)
            else:
                aged.append(signal)

        total = len(signals)
        return {
            "recent": len(recent) / max(1, total),
            "moderate": len(moderate) / max(1, total),
            "aged": len(aged) / max(1, total),
            "signal_counts": {
                "recent": len(recent),
                "moderate": len(moderate),
                "aged": len(aged),
            },
        }

    @staticmethod
    def compute_signal_variance(values: List[float]) -> float:
        """Compute variance of signal values; handles single/empty data gracefully"""
        if len(values) < 2:
            return 0.0

        try:
            return stdev(values)
        except (ValueError, ZeroDivisionError):
            return 0.0

    @staticmethod
    def compute_signal_recency(signals: List[Dict[str, Any]]) -> float:
        """Return average age of signals in hours"""
        if not signals:
            return 9999.0  # Very old (represents no data)

        now = datetime.now(UTC)
        ages = []

        for signal in signals:
            ts = signal.get("timestamp")
            if isinstance(ts, str):
                try:
                    ts = datetime.fromisoformat(ts.replace("Z", "+00:00"))
                except (ValueError, AttributeError):
                    continue
            # If ts is a datetime but offset-naive, localize to UTC
            if isinstance(ts, datetime) and ts.tzinfo is None:
                ts = ts.replace(tzinfo=UTC)

            if ts:
                age_hours = (now - ts).total_seconds() / 3600.0
                ages.append(age_hours)

        if not ages:
            return 9999.0

        return mean(ages)
