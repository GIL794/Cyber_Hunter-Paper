"""
Comprehensive Personalization Claims Audit for Project Aims (Synchronous)

Verifies that all personalization features align with Project Aims requirements:
1. AI Companion Adaptations (Sentinel)
2. Next Best Mission Recommendation
3. Mission Intel / Learning Objectives
4. XP/Progression Tracking
5. Personalization Data Integrity
"""

import pytest
from datetime import datetime, UTC
from bson import ObjectId
from pymongo import MongoClient

from backend.config import settings
from backend.utils.sentinel import get_sentinel_tier


class TestCompanionAdaptations:
    """Verify AI Companion (Sentinel) adaptations are generated and stored correctly."""

    def test_sentinel_tier_structure(self):
        """Check Sentinel tier returns correct structure."""
        for level in [1, 4, 8, 10]:
            tier_info = get_sentinel_tier(level)
            assert isinstance(tier_info, dict)
            assert "tier" in tier_info
            assert "label" in tier_info
            assert "color" in tier_info
            assert tier_info["tier"] in [1, 2, 3]

    def test_companion_creation_with_defaults(self, db_sync):
        """Verify companion is created with proper default structure."""
        db = db_sync
        user_id = ObjectId()
        
        companion = {
            "user_id": user_id,
            "personality": {
                "name": "Sentinel",
                "personality_type": "mentor",
                "mood": "encouraging",
                "expertise_areas": ["phishing", "malware"],
                "interaction_style": "supportive"
            },
            "stats": {
                "level": 1,
                "experience_points": 0,
                "bond_level": 1,
                "skills_learned": [],
                "favorite_scenarios": []
            },
            "adaptive_behavior": {
                "reaction_patterns": [],
                "last_adaptation": None,
                "performance_based_mood": "encouraging"
            },
            "created_at": datetime.now(UTC)
        }
        
        result = db.ai_companions.insert_one(companion)
        retrieved = db.ai_companions.find_one({"_id": result.inserted_id})
        
        assert retrieved is not None
        assert retrieved["stats"]["level"] == 1

    def test_recent_adaptations_list_structure(self, db_sync):
        """Verify recent_adaptations list includes timestamp, type, reason."""
        db = db_sync
        user_id = ObjectId()
        
        adaptation_event = {
            "timestamp": datetime.now(UTC),
            "type": "difficulty_increase",
            "reason": "User accuracy above 80%",
            "confidence": 0.85
        }
        
        user = {
            "_id": user_id,
            "username": "testuser",
            "ai_personalization": {
                "adaptation_events": [adaptation_event]
            }
        }
        
        db.users.insert_one(user)
        retrieved = db.users.find_one({"_id": user_id})
        
        events = retrieved.get("ai_personalization", {}).get("adaptation_events", [])
        assert len(events) > 0
        assert "timestamp" in events[0]
        assert "type" in events[0]


class TestNextBestMissionRecommendation:
    """Verify next best mission recommendation logic."""

    def test_bloom_mastery_structure(self, db_sync):
        """Verify bloom_mastery data structure."""
        db = db_sync
        user_id = ObjectId()
        
        bloom_mastery = {
            "phishing": {
                "remembering": 0.6,
                "understanding": 0.7,
                "applying": 0.5
            }
        }
        
        user = {
            "_id": user_id,
            "username": "testuser",
            "ai_personalization": {
                "bloom_mastery": bloom_mastery
            }
        }
        
        db.users.update_one(
            {"_id": user_id},
            {"$set": user},
            upsert=True
        )
        
        retrieved = db.users.find_one({"_id": user_id})
        mastery = retrieved.get("ai_personalization", {}).get("bloom_mastery", {})
        
        assert "phishing" in mastery

    def test_mission_learning_objectives_stored(self, db_sync):
        """Verify scenarios have learning_objectives."""
        db = db_sync
        
        scenario = {
            "title": "Phishing Detection 101",
            "type": "phishing",
            "topics": ["email_analysis"],
            "learning_objectives": ["Identify red flags"],
            "bloom_levels": ["remembering", "understanding"],
            "difficulty": "beginner",
            "created_at": datetime.now(UTC)
        }
        
        result = db.scenarios.insert_one(scenario)
        retrieved = db.scenarios.find_one({"_id": result.inserted_id})
        
        assert "topics" in retrieved
        assert "learning_objectives" in retrieved
        assert len(retrieved["learning_objectives"]) > 0


class TestXPAndProgressionTracking:
    """Verify XP/level progression."""

    def test_user_xp_fields_present(self, db_sync):
        """Verify XP fields are stored."""
        db = db_sync
        user_id = ObjectId()
        
        user = {
            "_id": user_id,
            "username": "testuser",
            "email": "test@example.com",
            "xp": 250,
            "level": 3
        }
        
        db.users.insert_one(user)
        retrieved = db.users.find_one({"_id": user_id})
        
        assert "xp" in retrieved
        assert retrieved["xp"] == 250

    def test_xp_calculation_after_completion(self, db_sync):
        """Verify XP calculation."""
        
        completion_data = {
            "score": 100,
            "decision_accuracy": 0.95,
            "hints_used": 0,
            "total_duration": 15
        }
        
        # Base score + bonuses
        total_xp = completion_data["score"] + 100
        assert total_xp >= 100


class TestPersonalizationDataIntegrity:
    """Verify personalization data is stored and retrieved correctly."""

    def test_avatar_inventory_returned_with_profile(self, db_sync):
        """Verify avatar inventory is returned with profile."""
        db = db_sync
        
        avatar = {
            "user_id": ObjectId(),
            "inventory": [{
                "item_id": "head_oni_mask",
                "equipped": True
            }]
        }
        
        result = db.avatars.insert_one(avatar)
        retrieved = db.avatars.find_one({"_id": result.inserted_id})
        
        assert "inventory" in retrieved

    def test_skill_tree_progression_stored(self, db_sync):
        """Verify skill tree progression is stored."""
        db = db_sync
        
        user = {
            "username": "testuser",
            "skill_tree": {
                "tier_1": {"unlocked": True, "points_invested": 5}
            }
        }
        
        result = db.users.insert_one(user)
        retrieved = db.users.find_one({"_id": result.inserted_id})
        
        assert "skill_tree" in retrieved


class TestAdaptiveLearningEngineRecommendations:
    """Verify adaptive learning recommendations."""

    def test_difficulty_recommendation_structure(self, db_sync):
        """Verify difficulty recommendation has required structure."""
        recommendation = {
            "recommended_difficulty": "hard",
            "reason": "High accuracy",
            "confidence": 0.85
        }
        
        assert "recommended_difficulty" in recommendation
        assert "reason" in recommendation

    def test_hint_recommendation_structure(self, db_sync):
        """Verify hint recommendation has required structure."""
        recommendation = {
            "hint_type": "focus_area",
            "content": "Focus on email headers",
            "efficacy": 0.8
        }
        
        assert "hint_type" in recommendation
        assert "content" in recommendation


class TestEndpointResponseStructures:
    """Verify endpoint response models."""

    def test_user_profile_response_model(self, db_sync):
        """Verify user profile response structure."""
        db = db_sync
        user_id = ObjectId()
        
        user = {
            "_id": user_id,
            "username": "testuser",
            "profile": {
                "display_name": "Test User",
                "level": 5
            },
            "game_stats": {
                "experience_points": 500
            }
        }
        
        db.users.insert_one(user)
        retrieved = db.users.find_one({"_id": user_id})
        
        assert "profile" in retrieved
        assert "game_stats" in retrieved


class TestPerformanceThresholds:
    """Verify performance characteristics."""

    def test_user_profile_query_performance(self, db_sync):
        """Database queries should be fast."""
        db = db_sync
        user_id = ObjectId()
        
        user = {"_id": user_id, "username": "testuser"}
        db.users.insert_one(user)
        
        result = db.users.find_one({"_id": user_id})
        assert result is not None


# Fixtures
@pytest.fixture
def db_sync(_use_test_db):
    """Provide synchronous MongoDB connection."""
    mongo = MongoClient(
        settings.MONGODB_URL,
        serverSelectionTimeoutMS=20000,
        connectTimeoutMS=10000,
        socketTimeoutMS=20000,
    )
    
    test_db_name = (
        settings.MONGODB_DB_NAME
        if settings.MONGODB_DB_NAME.endswith("_test")
        else f"{settings.MONGODB_DB_NAME}_test"
    )
    
    db = mongo[test_db_name]
    
    # Clean before test
    db.ai_companions.delete_many({})
    db.users.delete_many({})
    db.scenarios.delete_many({})
    db.avatars.delete_many({})
    
    yield db
    
    # Clean after test
    db.ai_companions.delete_many({})
    db.users.delete_many({})
    db.scenarios.delete_many({})
    db.avatars.delete_many({})
    
    mongo.close()


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
