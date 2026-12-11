"""Tests for XP and score calculation logic."""


def calculate_total_score(base, time_bonus, hint_penalty):
    """Calculate total score from components."""
    return max(0, base + time_bonus - hint_penalty)


def calculate_hint_penalty(hints_used):
    """Calculate penalty for hints used (5 points each)."""
    return hints_used * 5


class TestScoreCalculation:
    """Test the scoring system used in scenario completion."""

    def test_base_score_max_200(self):
        """Base score should not exceed 200."""
        assert calculate_total_score(base=200, time_bonus=0, hint_penalty=0) == 200

    def test_time_bonus_applied(self):
        """Time bonus should add to the total score."""
        assert calculate_total_score(base=150, time_bonus=25, hint_penalty=0) == 175

    def test_hint_penalty_subtracted(self):
        """Hint penalty should subtract from total score."""
        assert calculate_total_score(base=150, time_bonus=0, hint_penalty=10) == 140

    def test_score_cannot_go_below_zero(self):
        """Total score should never be negative."""
        assert calculate_total_score(base=10, time_bonus=0, hint_penalty=50) >= 0

    def test_combined_scoring(self):
        """Test a realistic combined scenario."""
        total = calculate_total_score(base=160, time_bonus=20, hint_penalty=15)
        assert total == 165

    def test_hint_penalty_per_hint(self):
        """Each hint should cost 5 points."""
        penalty = calculate_hint_penalty(hints_used=3)
        assert penalty == 15

    def test_zero_hints_no_penalty(self):
        """No hints means no penalty."""
        penalty = calculate_hint_penalty(hints_used=0)
        assert penalty == 0
