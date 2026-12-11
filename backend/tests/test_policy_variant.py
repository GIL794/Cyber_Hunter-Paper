from backend.services.policy_variant import resolve_policy_variant, variant_thresholds


def test_resolve_policy_variant_deterministic_for_user():
    user_id = "64b3e220f6d9a5a0f4450012"
    first = resolve_policy_variant(user_id)
    second = resolve_policy_variant(user_id)
    assert first == second
    assert first in {"weighted_hysteresis_v1", "weighted_hysteresis_v1b"}


def test_resolve_policy_variant_prefers_user_doc_assignment():
    user_doc = {"ai_personalization": {"policy_variant": "weighted_hysteresis_v1b"}}
    resolved = resolve_policy_variant("some-user", user_doc)
    assert resolved == "weighted_hysteresis_v1b"


def test_variant_thresholds_differ_between_variants():
    base = variant_thresholds("weighted_hysteresis_v1")
    alt = variant_thresholds("weighted_hysteresis_v1b")
    assert base != alt
    assert alt["increase_accuracy"] >= base["increase_accuracy"]
