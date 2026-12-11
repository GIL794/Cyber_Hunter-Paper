"""Policy variant assignment helpers for personalization experimentation."""

from __future__ import annotations

import hashlib
from typing import Any


DEFAULT_POLICY_VARIANT = "weighted_hysteresis_v1"
EXPERIMENT_POLICY_VARIANTS = ["weighted_hysteresis_v1", "weighted_hysteresis_v1b"]


def _stable_bucket(value: str, modulo: int) -> int:
    digest = hashlib.sha256(value.encode("utf-8")).hexdigest()
    return int(digest[:8], 16) % modulo


def resolve_policy_variant(user_id: str, user_doc: dict[str, Any] | None = None) -> str:
    if isinstance(user_doc, dict):
        existing = ((user_doc.get("ai_personalization") or {}).get("policy_variant"))
        if isinstance(existing, str) and existing in EXPERIMENT_POLICY_VARIANTS:
            return existing

    if not user_id:
        return DEFAULT_POLICY_VARIANT

    return EXPERIMENT_POLICY_VARIANTS[_stable_bucket(user_id, len(EXPERIMENT_POLICY_VARIANTS))]


def variant_thresholds(policy_variant: str) -> dict[str, float]:
    if policy_variant == "weighted_hysteresis_v1b":
        return {
            "increase_accuracy": 0.84,
            "increase_score": 80.0,
            "decrease_accuracy": 0.42,
            "hysteresis_increase_guard": 0.88,
            "hysteresis_decrease_guard": 0.40,
        }
    return {
        "increase_accuracy": 0.82,
        "increase_score": 78.0,
        "decrease_accuracy": 0.45,
        "hysteresis_increase_guard": 0.86,
        "hysteresis_decrease_guard": 0.38,
    }
