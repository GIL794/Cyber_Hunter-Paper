"""Tests for Sentinel NPC tier calculation."""
import pytest
from backend.utils.sentinel import get_sentinel_tier


class TestSentinelTier:
    """Test the NPC tier mapping to user levels."""

    @pytest.mark.parametrize("level,expected_tier", [
        (1, 1), (2, 1), (3, 1), (4, 1), (5, 1),
        (6, 2), (7, 2), (14, 2),
        (15, 3), (100, 3),
    ])
    def test_tier_boundaries(self, level, expected_tier):
        """Verify tier boundaries are correct."""
        assert get_sentinel_tier(level)["tier"] == expected_tier

    def test_invalid_level_zero(self):
        """Level 0 should default to tier 1."""
        assert get_sentinel_tier(0)["tier"] == 1

    def test_negative_level(self):
        """Negative level should default to tier 1."""
        assert get_sentinel_tier(-1)["tier"] == 1
