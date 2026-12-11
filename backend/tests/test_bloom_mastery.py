"""Tests for Bloom's Taxonomy mastery calculation."""


BLOOM_LEVELS = ["remember", "understand", "apply", "analyze", "evaluate"]


def get_bloom_level(chapter):
    """Map chapter number (1-5) to Bloom's level."""
    if 1 <= chapter <= len(BLOOM_LEVELS):
        return BLOOM_LEVELS[chapter - 1]
    return "remember"


def calculate_bloom_mastery(correct, total):
    """Calculate mastery percentage for a Bloom's level."""
    if total == 0:
        return 0.0
    return round(correct / total, 2)


class TestBloomMastery:
    """Test the Bloom's level inference and mastery calculations."""

    def test_chapter_to_bloom_mapping(self):
        """Each chapter maps to a specific Bloom's level."""
        assert get_bloom_level(chapter=1) == "remember"
        assert get_bloom_level(chapter=2) == "understand"
        assert get_bloom_level(chapter=3) == "apply"
        assert get_bloom_level(chapter=4) == "analyze"
        assert get_bloom_level(chapter=5) == "evaluate"

    def test_mastery_percentage_calculation(self):
        """Mastery should be correct/total for a given level."""
        mastery = calculate_bloom_mastery(correct=3, total=4)
        assert mastery == 0.75

    def test_mastery_zero_division(self):
        """Zero total attempts should return 0 mastery, not error."""
        mastery = calculate_bloom_mastery(correct=0, total=0)
        assert mastery == 0.0

    def test_mastery_perfect(self):
        """All correct should give 1.0 mastery."""
        mastery = calculate_bloom_mastery(correct=5, total=5)
        assert mastery == 1.0
