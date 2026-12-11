"""Tests for the adaptive difficulty engine."""


DIFFICULTY_LEVELS = ["beginner", "intermediate", "advanced"]


def adjust_difficulty(current, accuracy):
    """Adjust difficulty based on user accuracy."""
    idx = DIFFICULTY_LEVELS.index(current)
    if accuracy >= 0.80 and idx < len(DIFFICULTY_LEVELS) - 1:
        return DIFFICULTY_LEVELS[idx + 1]
    elif accuracy < 0.40 and idx > 0:
        return DIFFICULTY_LEVELS[idx - 1]
    return current


class TestAdaptiveDifficulty:
    """Test difficulty adjustment based on user performance."""

    def test_high_performance_increases_difficulty(self):
        """Users scoring above 80% should get harder content."""
        new_difficulty = adjust_difficulty(current="beginner", accuracy=0.90)
        assert new_difficulty == "intermediate"

    def test_low_performance_decreases_difficulty(self):
        """Users scoring below 40% should get easier content."""
        new_difficulty = adjust_difficulty(current="intermediate", accuracy=0.30)
        assert new_difficulty == "beginner"

    def test_medium_performance_stays(self):
        """Users scoring 40-80% should stay at current level."""
        new_difficulty = adjust_difficulty(current="intermediate", accuracy=0.60)
        assert new_difficulty == "intermediate"

    def test_cannot_go_below_beginner(self):
        """Difficulty should not drop below beginner."""
        new_difficulty = adjust_difficulty(current="beginner", accuracy=0.10)
        assert new_difficulty == "beginner"

    def test_cannot_go_above_advanced(self):
        """Difficulty should not exceed advanced."""
        new_difficulty = adjust_difficulty(current="advanced", accuracy=0.95)
        assert new_difficulty == "advanced"
