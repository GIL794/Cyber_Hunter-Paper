"""
User Management API Endpoints
Handles user profiles, stats, and preferences
"""

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, model_validator
from typing import Dict, Optional
from bson import ObjectId
from datetime import datetime, UTC

from backend.database import get_db
from backend.auth.utils import get_current_user, get_current_active_user
from backend.utils.helpers import serialize_mongo

router = APIRouter()

# Request/Response Models
class ExperienceUpdate(BaseModel):
    experience: int = Field(..., gt=0, description="Experience points to add")

class OnboardingUpdate(BaseModel):
    """Fields submitted during the onboarding flow."""
    familiarity_level: Optional[str] = Field(
        None,
        description="Self-reported cybersecurity familiarity: beginner | intermediate | advanced"
    )
    assessment_score: Optional[float] = Field(
        None,
        ge=0,
        le=100,
        description="Initial assessment score 0-100"
    )
    initial_assessment_score: Optional[float] = Field(
        None,
        ge=0,
        le=100,
        description="Pre-quiz baseline score for KPI infra"
    )
    assessment_total_questions: Optional[int] = Field(
        None,
        ge=0,
        description="Total onboarding assessment questions presented"
    )
    assessment_correct_answers: Optional[int] = Field(
        None,
        ge=0,
        description="Number of correct answers in onboarding assessment"
    )
    assessment_answered_questions: Optional[int] = Field(
        None,
        ge=0,
        description="Number of onboarding assessment questions answered"
    )
    assessment_responses: Optional[Dict[str, str]] = Field(
        None,
        description="Per-question selected option IDs from onboarding assessment"
    )
    onboarding_completed: Optional[bool] = Field(
        None,
        description="Whether the user has completed onboarding"
    )
    display_name: Optional[str] = Field(
        None,
        min_length=1,
        max_length=50,
        description="Chosen operative handle / display name"
    )
    selected_avatar_preset: Optional[str] = Field(
        None,
        description="Selected avatar preset during onboarding"
    )

    @model_validator(mode="after")
    def validate_assessment_invariants(self):
        total = self.assessment_total_questions
        correct = self.assessment_correct_answers
        answered = self.assessment_answered_questions
        responses = self.assessment_responses
        score = self.assessment_score

        if total is not None:
            if correct is not None and correct > total:
                raise ValueError("assessment_correct_answers cannot exceed assessment_total_questions")
            if answered is not None and answered > total:
                raise ValueError("assessment_answered_questions cannot exceed assessment_total_questions")

        if responses is not None and answered is not None and len(responses) != answered:
            raise ValueError("assessment_responses count must match assessment_answered_questions")

        if total is not None and correct is not None and total > 0 and score is not None:
            expected_score = (correct / total) * 100
            if abs(score - expected_score) > 0.6:
                raise ValueError("assessment_score is inconsistent with correct answers and total questions")

        return self

class UserResponse(BaseModel):
    user_id: str
    username: str
    email: str
    role: str = "user"
    profile: Dict
    game_stats: Dict
    ai_personalization: Optional[Dict] = None
    social: Dict = {}
    is_active: bool = True
    level: int = 1
    xp: int = 0
    created_at: datetime
    last_active: Optional[datetime] = None
    updated_at: Optional[datetime] = None

@router.put("/me")
async def update_onboarding(
    data: OnboardingUpdate,
    current_user: Dict = Depends(get_current_user),
    db=Depends(get_db),
):
    """Update current user's onboarding / profile fields."""
    user_id = current_user["id"]

    update_fields: Dict = {}
    if data.familiarity_level is not None:
        update_fields["profile.familiarity_level"] = data.familiarity_level
    if data.assessment_score is not None:
        update_fields["profile.assessment_score"] = data.assessment_score
    if data.initial_assessment_score is not None:
        update_fields["profile.initial_assessment_score"] = data.initial_assessment_score
    if data.assessment_total_questions is not None:
        update_fields["profile.assessment_total_questions"] = data.assessment_total_questions
    if data.assessment_correct_answers is not None:
        update_fields["profile.assessment_correct_answers"] = data.assessment_correct_answers
    if data.assessment_answered_questions is not None:
        update_fields["profile.assessment_answered_questions"] = data.assessment_answered_questions
    if data.assessment_responses is not None:
        update_fields["profile.assessment_responses"] = data.assessment_responses
    if data.onboarding_completed is not None:
        update_fields["profile.onboarding_completed"] = data.onboarding_completed
    if data.display_name is not None:
        update_fields["profile.display_name"] = data.display_name
    if data.selected_avatar_preset is not None:
        update_fields["profile.selected_avatar_preset"] = data.selected_avatar_preset

    if not update_fields:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No fields to update",
        )

    result = await db.users.update_one(
        {"_id": ObjectId(user_id)},
        {"$set": update_fields},
    )
    if result.matched_count == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    return {"status": "ok", "updated": list(update_fields.keys())}


@router.get("/me", response_model=UserResponse)
async def get_current_user_profile(
    current_user: Dict = Depends(get_current_active_user),
):
    """Get the current authenticated user's profile"""
    # current_user already contains the full user document from DB
    user = serialize_mongo(current_user)
    user["user_id"] = user.pop("id") # current_user handled id stringification already
    return user


@router.get("/{user_id}", response_model=UserResponse)
async def get_user(
    user_id: str,
    current_user: Dict = Depends(get_current_active_user),
    db=Depends(get_db),
):
    """Get user by ID (authenticated)"""
    # Fix Step 2: Ensure Auth Guard matches plan's requirement
    if current_user["id"] != user_id and current_user.get("role") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to view this user"
        )
    if not ObjectId.is_valid(user_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid user ID format"
        )
    
    user = await db.users.find_one({"_id": ObjectId(user_id)})
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    user = serialize_mongo(user)
    # Remove sensitive data
    user.pop("password", None)
    user["user_id"] = user.pop("_id")
    
    return user


async def _apply_xp(user_id: str, xp_amount: int, db) -> Dict:
    """
    Apply experience points to user and recalculate level.

    User level progression is intentionally linear:
        level = floor(xp / 100) + 1
    This matches the frontend formula in gameUtils.js.

    Note: The AI companion uses a different, square-root-based progression
    (see backend/utils/helpers.py: calculate_companion_level) to ensure
    the companion evolves more slowly than the user.
    """
    if not ObjectId.is_valid(user_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid user ID format"
        )
    
    # Find user first to get current XP
    user = await db.users.find_one({"_id": ObjectId(user_id)})
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    current_xp = user.get("xp", 0)
    new_xp = current_xp + xp_amount
    new_level = int(new_xp / 100) + 1  # floor(xp / 100) + 1
    
    # Update user XP and level
    await db.users.update_one(
        {"_id": ObjectId(user_id)},
        {
            "$set": {
                "xp": new_xp,
                "level": new_level,
                "game_stats.experience_points": new_xp,
                "updated_at": datetime.now(UTC)
            }
        }
    )
    
    return {
        "user_id": user_id,
        "xp_awarded": xp_amount,
        "total_xp": new_xp,
        "level": new_level,
        "message": f"Awarded {xp_amount} XP. Total XP: {new_xp}, Level: {new_level}"
    }


@router.post("/{user_id}/experience")
async def add_experience(
    user_id: str,
    experience_data: ExperienceUpdate,
    current_user: Dict = Depends(get_current_active_user),
    db=Depends(get_db)
):
    """Add experience points to user (authenticated, owner or admin only)"""
    if current_user["id"] != user_id and current_user.get("role") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to modify this user's experience"
        )
    return await _apply_xp(user_id, experience_data.experience, db)