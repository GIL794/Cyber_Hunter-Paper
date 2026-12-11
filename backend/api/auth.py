"""
Authentication API Endpoints
Handles user registration, login, and token management
"""

from anyio import CapacityLimiter, to_thread
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.security import OAuth2PasswordRequestForm
from bson import ObjectId
from pymongo.errors import DuplicateKeyError
from pydantic import BaseModel, EmailStr, Field
from datetime import datetime, timezone
from typing import Optional
import asyncio

from backend.database import get_db
from backend.auth.utils import (
    verify_password,
    get_password_hash,
    get_current_user,
)

from backend.auth.sessions import (
    clear_refresh_cookie, require_auth_origin, revoke_cookie_session, rotate_session, start_session,
)

from backend.services.rate_limits import check_auth_quota

router = APIRouter()
# Bound CPU-heavy authentication work so it cannot occupy the API event loop.
_password_work = CapacityLimiter(4)
CREDENTIAL_SCHEMA_VERSION = 1

# Request/Response Models
class UserRegister(BaseModel):
    username: str = Field(..., min_length=3, max_length=50, pattern=r'^[a-zA-Z0-9_.-]+$')
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=256)
    display_name: Optional[str] = Field(default=None, max_length=100)

class UserLogin(BaseModel):
    username: str = Field(min_length=1, max_length=320)
    password: str = Field(min_length=1, max_length=4096)

class Token(BaseModel):
    access_token: str
    token_type: str
    user_id: str

@router.post("/register", response_model=Token, status_code=status.HTTP_201_CREATED)
async def register(user_data: UserRegister, request: Request, response: Response, db=Depends(get_db)):
    """
    Register a new user
    
    - Creates user account
    - Initializes profile and game stats
    - Returns access token
    """
    require_auth_origin(request, required=False)
    if len(user_data.password.encode()) > 72:
        raise HTTPException(status_code=422, detail="Password exceeds 72 UTF-8 bytes")
    normalized_username = user_data.username.strip()
    normalized_email = user_data.email.strip().lower()
    await check_auth_quota(db, request, "Registration", normalized_username)

    existing_user, existing_email = await asyncio.gather(
        db.users.find_one({"username": normalized_username}),
        db.users.find_one({"email": normalized_email}),
    )

    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already registered"
        )
    
    if existing_email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )
    
    # Personalization defaults
    from backend.ai.personalisation import personalisation_engine
    default_personalization = personalisation_engine._default_reaction_insights()

    # Create user document
    now = datetime.now(timezone.utc)
    user_doc = {
        "username": normalized_username,
        "email": normalized_email,
        "password": await to_thread.run_sync(get_password_hash, user_data.password, limiter=_password_work),
        "password_policy_version": CREDENTIAL_SCHEMA_VERSION,
        "role": "user",
        "profile": {
            "display_name": user_data.display_name or normalized_username,
            "level": 1,
            "avatar_url": "",
            "current_streak": 0,
            "longest_streak": 0,
            "onboarding_completed": False,
            "familiarity_level": None,
            "assessment_score": None,
            "initial_assessment_score": None,
            "assessment_total_questions": None,
            "assessment_correct_answers": None,
            "assessment_answered_questions": None,
            "assessment_responses": {},
        },
        "game_stats": {
            "character_class": "Cyber Detective",
            "experience_points": 0,
            "skill_points": {
                "technical": 0,
                "social": 0,
                "analytical": 0
            },
            "achievements": [],
            "currency": 100,  # Starting currency
            "inventory": []
        },
        "ai_personalization": {
            "learning_style": "visual",
            "engagement_patterns": default_personalization,
            "last_updated": now
        },
        "social": {
            "guild_id": None,
            "friends": []
        },
        "created_at": now,
        "last_active": now,
        "is_active": True,
        "level": 1,
        "xp": 0,
        "updated_at": now
    }
    
    # Insert user
    try:
        result = await db.users.insert_one(user_doc)
    except DuplicateKeyError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username or email already registered",
        ) from None
    user_id = str(result.inserted_id)
    
    # Create default avatar and AI companion in parallel
    default_avatar = {
        "user_id": result.inserted_id,
        "name": "Cyber Guardian",
        "appearance": {
            "preset": "cyber_guardian",
            "skin_tone": "#f4c2a0",
            "hair_style": "short",
            "hair_color": "#2d1f1f",
            "eye_color": "#654321",
            "facial_hair": "none",
            "body_type": "average"
        },
        "equipped": {
            "head": "head_neural_link",
            "torso": "torso_rookie_jacket",
            "legs": "legs_rookie_pants",
            "feet": "feet_rookie_boots"
        },
        "owned_items": [
            "head_neural_link", "torso_rookie_jacket", "legs_rookie_pants", 
            "feet_rookie_boots", "hud_default", "companion_orb"
        ],
        "active_hud_theme_id": "hud_default",
        "created_at": datetime.now(timezone.utc),
        "updated_at": datetime.now(timezone.utc)
    }
    
    default_companion = {
        "user_id": result.inserted_id,
        "personality": {
            "name": "CyberPal",
            "personality_type": "mentor",
            "mood": "encouraging",
            "expertise_areas": ["phishing", "malware", "social_engineering"],
            "interaction_style": "supportive"
        },
        "stats": {
            "level": 1,
            "experience_points": 0,
            "bond_level": 1,
            "skills_learned": [],
            "favorite_scenarios": []
        },
        "recent_changes": {},
        "appearance": {
            "avatar_type": "robot",
            "color_scheme": "blue",
            "accessories": [],
            "animation_style": "friendly"
        },
        "conversation_history": [],
        "last_interaction": None,
        "created_at": datetime.now(timezone.utc)
    }

    await asyncio.gather(
        db.avatars.insert_one(default_avatar),
        db.ai_companions.insert_one(default_companion)
    )
    
    return await start_session(db, response, user_id, normalized_username)

@router.post("/login", response_model=Token)
async def login(user_data: UserLogin, request: Request, response: Response, db=Depends(get_db)):
    """
    Login with username and password
    
    - Authenticates user
    - Returns access token
    """
    # Find user (allow username or email identifier, and ignore accidental spaces)
    require_auth_origin(request, required=False)
    identifier = user_data.username.strip()
    await check_auth_quota(db, request, "Login", identifier)
    user = await db.users.find_one({"username": identifier})
    if not user and "@" in identifier:
        user = await db.users.find_one({"email": identifier.lower()})
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"}
        )
    
    # Verify password
    if not await to_thread.run_sync(verify_password, user_data.password, user["password"], not user.get("password_policy_version"), limiter=_password_work):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"}
        )
    
    # Check if user is active
    if not user.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Inactive user account"
        )
    
    # Update last active
    await db.users.update_one(
        {"_id": user["_id"]},
        {"$set": {"last_active": datetime.now(timezone.utc)}}
    )
    
    return await start_session(
        db, response, str(user["_id"]), user.get("username", identifier), user.get("session_version", 0),
    )

@router.post("/token", response_model=Token)
async def login_oauth(
    request: Request,
    response: Response,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db=Depends(get_db)
):
    """OAuth2 compatible token login"""
    user_data = UserLogin(username=form_data.username, password=form_data.password)
    return await login(user_data, request, response, db)


@router.post("/refresh", response_model=Token)
async def refresh_token(request: Request, response: Response, db=Depends(get_db)):
    require_auth_origin(request)
    rotated = await rotate_session(db, request, response)
    if rotated is None:
        raise HTTPException(status_code=401, detail="Invalid or revoked refresh session")
    return rotated


@router.post("/logout", status_code=204)
async def logout(request: Request, response: Response, db=Depends(get_db)):
    require_auth_origin(request)
    await revoke_cookie_session(db, request)
    clear_refresh_cookie(response)


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=4096)
    new_password: str = Field(min_length=8, max_length=72)


@router.post("/change-password", status_code=204)
async def change_password(
    changes: PasswordChange, response: Response, current_user=Depends(get_current_user), db=Depends(get_db),
):
    user_id = current_user["id"]
    user = await db.users.find_one({"_id": ObjectId(user_id)})
    if not user or not await to_thread.run_sync(
        verify_password, changes.current_password, user["password"], not user.get("password_policy_version"), limiter=_password_work
    ):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    if len(changes.new_password.encode()) > 72:
        raise HTTPException(status_code=422, detail="New password exceeds 72 UTF-8 bytes")
    password = await to_thread.run_sync(get_password_hash, changes.new_password, limiter=_password_work)
    result = await db.users.update_one(
        {"_id": user["_id"], "password": user["password"]},
        {"$set": {"password": password, "password_policy_version": CREDENTIAL_SCHEMA_VERSION}, "$inc": {"session_version": 1}},
    )
    if result.modified_count != 1:
        raise HTTPException(status_code=409, detail="Password changed concurrently")
    await db.auth_sessions.update_many(
        {"user_id": user_id, "version": {"$lte": user.get("session_version", 0)}},
        {"$set": {"revoked": True}},
    )
    clear_refresh_cookie(response)
