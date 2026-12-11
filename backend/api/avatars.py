"""
Avatar Customization API
Handles avatar appearance, equipment, and cosmetic items
"""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional, Dict, Any
from bson import ObjectId
from datetime import datetime, UTC

from backend.database import get_db
from backend.auth.utils import get_current_active_user

from backend.api.items import lazy_seed

router = APIRouter()

class AvatarAppearance(BaseModel):
    skin_tone: Optional[str] = None
    hair_style: Optional[str] = None
    hair_color: Optional[str] = None
    eye_color: Optional[str] = None
    facial_hair: Optional[str] = None
    body_type: Optional[str] = None
    name: Optional[str] = None
    preset: Optional[str] = None


class EquipItemRequest(BaseModel):
    slot: str
    item_id: str


async def _get_or_create_avatar(user_id: str, db) -> Dict[str, Any]:
    if not ObjectId.is_valid(user_id):
        raise HTTPException(status_code=400, detail="Invalid user ID")
    
    # Ensure items are seeded if any access is made to avatars
    await lazy_seed(db)
    
    user_obj_id = ObjectId(user_id)
    avatar = await db.avatars.find_one({"user_id": user_obj_id})
    
    if not avatar:
        default_avatar = {
            "user_id": user_obj_id,
            "name": "Cyber Guardian",
            "appearance": {
                "skin_tone": "#f4c2a0",
                "hair_style": "short",
                "hair_color": "#2d1f1f",
                "eye_color": "#654321",
                "facial_hair": "none",
                "body_type": "average",
            },
            "equipped": {
                "head": "head_neural_link",
                "torso": "torso_rookie_jacket",
                "legs": "legs_rookie_pants",
                "feet": "feet_rookie_boots",
                "companion_skin": "companion_dogbot"
            },
            "owned_items": [
                "head_neural_link", "torso_rookie_jacket", "legs_rookie_pants", 
                "feet_rookie_boots", "hud_default", "companion_orb", "companion_dogbot"
            ],
            "active_hud_theme_id": "hud_default",
            "created_at": datetime.now(UTC),
            "updated_at": datetime.now(UTC),
        }
        result = await db.avatars.insert_one(default_avatar)
        avatar = await db.avatars.find_one({"_id": result.inserted_id})
    
    # --- Migrate legacy avatars that lack the new 'equipped' dict ---
    if "equipped" not in avatar or not avatar.get("equipped"):
        default_equipped = {
            "head": "head_neural_link",
            "torso": "torso_rookie_jacket",
            "legs": "legs_rookie_pants",
            "feet": "feet_rookie_boots",
            "companion_skin": "companion_dogbot"
        }
        default_owned = [
            "head_neural_link", "torso_rookie_jacket", "legs_rookie_pants",
            "feet_rookie_boots", "hud_default", "companion_orb", "companion_dogbot"
        ]
        # Merge existing owned_items with defaults
        existing_owned = set(avatar.get("owned_items") or avatar.get("unlocked_items") or [])
        merged_owned = list(existing_owned | set(default_owned))
        
        await db.avatars.update_one(
            {"_id": avatar["_id"]},
            {"$set": {
                "equipped": default_equipped,
                "owned_items": merged_owned,
                "active_hud_theme_id": avatar.get("active_hud_theme_id") or "hud_default",
                "updated_at": datetime.now(UTC),
            }}
        )
        avatar["equipped"] = default_equipped
        avatar["owned_items"] = merged_owned
        avatar["active_hud_theme_id"] = avatar.get("active_hud_theme_id") or "hud_default"
        print(f"[avatars] Migrated legacy avatar for user {user_id}")
    
    # Ensure ID stringification
    avatar["_id"] = str(avatar["_id"])
    avatar["user_id"] = str(avatar["user_id"])

    # Normalize preset path for frontend compatibility (canonical: appearance.preset)
    appearance = avatar.get("appearance") or {}
    if not isinstance(appearance, dict):
        appearance = {}
    if not appearance.get("preset") and avatar.get("preset"):
        appearance["preset"] = avatar.get("preset")
    avatar["appearance"] = appearance
    return avatar



# Step 1a: Move /me and /items routes above /{user_id}
@router.get("/me")
async def get_my_avatar(
    current_user=Depends(get_current_active_user),
    db=Depends(get_db),
):
    """Get the current user's avatar (normalized)"""
    avatar = await _get_or_create_avatar(current_user["id"], db)
    # Step 1b: Normalize schema per release gate requirement (owned_items, name)
    avatar["name"] = avatar.get("name", "Cyber Guardian")
    avatar["owned_items"] = avatar.get("owned_items") or avatar.get("unlocked_items") or []
    return avatar

@router.get("/items")
async def get_all_avatar_items(
    current_user=Depends(get_current_active_user),
    db=Depends(get_db),
):
    """List all cosmetic items (redirects to logical items API if needed)"""
    from backend.api.items import list_items
    return await list_items(db, current_user)


@router.get("/{user_id}")
async def get_avatar(
    user_id: str,
    current_user=Depends(get_current_active_user),
    db=Depends(get_db),
):
    """Get avatar by user ID (authenticated)"""
    if user_id == "me":
        user_id = current_user["id"]

    # Users can only view their own avatar; admins can view any
    if current_user["id"] != user_id and current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Not authorized")
    avatar = await _get_or_create_avatar(user_id, db)
    # Normalize schema for consistency
    avatar["name"] = avatar.get("name", "Cyber Guardian")
    avatar["owned_items"] = avatar.get("owned_items") or avatar.get("unlocked_items") or []
    return avatar


@router.put("/{user_id}/appearance")
async def update_appearance(
    user_id: str,
    appearance: AvatarAppearance,
    db=Depends(get_db),
    current_user=Depends(get_current_active_user)
):
    """Update avatar appearance"""
    if user_id == "me":
        user_id = current_user["id"]

    if user_id != current_user["id"]:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    update_data = {
        k: v for k, v in appearance.model_dump().items() if v is not None
    }
    
    if not update_data:
        return {"message": "No appearance data to update"}
    
    # Separate top-level fields (name) from appearance sub-fields
    top_level_fields = {}
    appearance_fields = {}
    for k, v in update_data.items():
        if k in ("name",):
            top_level_fields[k] = v
        else:
            appearance_fields[k] = v
    
    # Build update query
    update_query = {}
    for k, v in appearance_fields.items():
        update_query[f"appearance.{k}"] = v
    for k, v in top_level_fields.items():
        update_query[k] = v
    if "preset" in update_data:
        # Keep canonical nested path and top-level mirror for legacy docs
        update_query["appearance.preset"] = update_data["preset"]
        update_query["preset"] = update_data["preset"]
    update_query["updated_at"] = datetime.now(UTC)
    
    result = await db.avatars.update_one(
        {"user_id": ObjectId(user_id)},
        {"$set": update_query}
    )
    
    if result.modified_count == 0:
        # It's possible nothing changed, but if the avatar didn't exist we'd have issues. 
        # Since we check auth, user exists.
        pass
    
    return {"message": "Appearance updated successfully"}


@router.post("/equip")
async def equip_item(
    payload: EquipItemRequest,
    db=Depends(get_db),
    current_user=Depends(get_current_active_user),
):
    user_id = current_user["id"]
    avatar = await _get_or_create_avatar(user_id, db)
    
    # Verify item exists in DB
    item = await db.cosmetic_items.find_one({"id": payload.item_id})
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
        
    # Check ownership
    unlocked = set(avatar.get("owned_items") or avatar.get("unlocked_items") or [])
    if payload.item_id not in unlocked:
        raise HTTPException(status_code=400, detail="Item not unlocked")
        
    # Check slot compatibility
    item_slot = item["slot"]
    target_slot = payload.slot
    
    # Allow some flexibility if needed, but generally enforce strict slot matching
    if item_slot != target_slot:
        raise HTTPException(status_code=400, detail=f"Item {payload.item_id} fits in {item_slot}, not {target_slot}")

    # Update
    update_fields = {
        f"equipped.{target_slot}": payload.item_id,
        "updated_at": datetime.now(UTC)
    }
    
    # If it's a HUD theme, also update the active theme
    if item["type"] == "hud_skin":
        update_fields["active_hud_theme_id"] = payload.item_id

    await db.avatars.update_one(
        {"user_id": ObjectId(user_id)},
        {"$set": update_fields},
    )
    
    updated = await db.avatars.find_one({"user_id": ObjectId(user_id)})
    updated["_id"] = str(updated["_id"])
    updated["user_id"] = str(updated["user_id"])
    return updated
