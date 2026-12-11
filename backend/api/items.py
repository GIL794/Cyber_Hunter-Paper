"""
Cosmetic Items API
Provides catalog and collections, and utilities to grant items
"""

from fastapi import APIRouter, Depends
from typing import List, Dict, Any
from bson import ObjectId

from backend.database import get_db
from backend.auth.utils import get_current_active_user

router = APIRouter()

# Expanded catalog with Cyberpunk/Watch Dogs aesthetic
DEFAULT_ITEMS: List[Dict[str, Any]] = [
    # --- CLOTHING: HEAD ---
    {
        "id": "head_neural_link",
        "name": "Neural Link v1",
        "type": "clothing",
        "slot": "head",
        "rarity": "common",
        "visual_asset": "head/neural_link_v1",
        "collection_id": "rookie_ops",
        "description": "Basic brain-computer interface.",
        "lore_text": "Standard issue Gen-1 link. It itches, but it works.",
        "learning_link": "Introduction to Human-Computer Interaction Security",
    },
    {
        "id": "head_oni_mask",
        "name": "Oni Mask",
        "type": "clothing",
        "slot": "head",
        "rarity": "legendary",
        "visual_asset": "head/oni_mask",
        "collection_id": "midnight_ronin",
        "description": "Traditional demon mask with AR tactical overlay.",
        "lore_text": "The face of the ghost in the machine.",
        "learning_link": "Augmented Reality Privacy Risks",
    },
    {
        "id": "head_glitch_visor",
        "name": "Glitch Visor",
        "type": "clothing",
        "slot": "head",
        "rarity": "rare",
        "visual_asset": "head/glitch_visor",
        "collection_id": "netrunner_prime",
        "description": "Visor that scrambles facial recognition features.",
        "lore_text": "They can't track what they can't see.",
        "learning_link": "Biometric Anti-Spoofing Techniques",
    },
    # --- CLOTHING: TORSO ---
    {
        "id": "torso_rookie_jacket",
        "name": "Ops Jacket",
        "type": "clothing",
        "slot": "torso",
        "rarity": "common",
        "visual_asset": "torso/rookie_jacket",
        "collection_id": "rookie_ops",
        "description": "Standard issue durable jacket.",
        "lore_text": "Smells like ozone and stale coffee.",
        "learning_link": "Physical Security Basics",
    },
    {
        "id": "torso_bomber_neon",
        "name": "Neon Bomber",
        "type": "clothing",
        "slot": "torso",
        "rarity": "rare",
        "visual_asset": "torso/bomber_neon",
        "collection_id": "street_samurai",
        "description": "High-visibility jacket with programmable LED strips.",
        "lore_text": "Be seen, but never identified.",
        "learning_link": "IoT Security Vulnerabilities",
    },
    {
        "id": "torso_corpo_suit",
        "name": "Exec Suit",
        "type": "clothing",
        "slot": "torso",
        "rarity": "epic",
        "visual_asset": "torso/corpo_suit",
        "collection_id": "corpo_agent",
        "description": "Armored ballistic weave disguised as a business suit.",
        "lore_text": "Dress for the job you want to steal.",
        "learning_link": "Social Engineering: Authority Bias",
    },
    # --- CLOTHING: LEGS ---
    {
        "id": "legs_rookie_pants",
        "name": "Ops Trousers",
        "type": "clothing",
        "slot": "legs",
        "rarity": "common",
        "visual_asset": "legs/rookie_pants",
        "collection_id": "rookie_ops",
        "description": "Cargo pants with multiple pockets for drives.",
        "lore_text": "Never enough pockets.",
        "learning_link": "Removable Media Security",
    },
    {
        "id": "legs_tech_joggers",
        "name": "Tech Joggers",
        "type": "clothing",
        "slot": "legs",
        "rarity": "rare",
        "visual_asset": "legs/tech_joggers",
        "collection_id": "street_samurai",
        "description": "Lightweight, breathable, with kinetic energy harvesting.",
        "lore_text": "Run forever.",
        "learning_link": "Energy Harvesting Attacks",
    },
    # --- CLOTHING: FEET ---
    {
        "id": "feet_rookie_boots",
        "name": "Ops Boots",
        "type": "clothing",
        "slot": "feet",
        "rarity": "common",
        "visual_asset": "feet/rookie_boots",
        "collection_id": "rookie_ops",
        "description": "Steel-toed boots for urban exploration.",
        "lore_text": "Ground yourself.",
        "learning_link": "Industrial Control Systems Safety",
    },
    {
        "id": "feet_mag_sneakers",
        "name": "Mag Sneakers",
        "type": "clothing",
        "slot": "feet",
        "rarity": "epic",
        "visual_asset": "feet/mag_sneakers",
        "collection_id": "netrunner_prime",
        "description": "Magnetic soles for climbing metallic surfaces.",
        "lore_text": "The sky is just another floor.",
        "learning_link": "Physical Access Control",
    },
    # --- WEAPONS / TOOLS ---
    {
        "id": "weapon_stun_baton",
        "name": "Stun Baton",
        "type": "weapon",
        "slot": "weapon_primary",
        "rarity": "common",
        "visual_asset": "weapon/stun_baton",
        "collection_id": "security_enforcer",
        "description": "Non-lethal electrical discharge weapon.",
        "lore_text": "Compliance guaranteed.",
        "learning_link": "Non-Lethal Weapons Policy",
    },
    {
        "id": "frag_001",
        "name": "GHOST FILE — ALPHA",
        "type": "data_fragment",
        "slot": "fragment",
        "rarity": "legendary",
        "collection_id": "data_fragments",
        "description": "Encrypted comms from an unknown operative…",
        "lore_text": "Encrypted comms from an unknown operative…",
        "unlock_condition": "Scenario completion",
        "learning_link": None,
    },
    {
        "id": "frag_002",
        "name": "GHOST FILE — BETA",
        "type": "data_fragment",
        "slot": "fragment",
        "rarity": "legendary",
        "collection_id": "data_fragments",
        "description": "The corporation knew. They always knew.",
        "lore_text": "The corporation knew. They always knew.",
        "unlock_condition": "Scenario completion (2nd run)",
        "learning_link": None,
    },
    {
        "id": "frag_003",
        "name": "DARK NET INTERCEPT",
        "type": "data_fragment",
        "slot": "fragment",
        "rarity": "legendary",
        "collection_id": "data_fragments",
        "description": "Transmission intercepted: SECTOR 7 compromised.",
        "lore_text": "Transmission intercepted: SECTOR 7 compromised.",
        "unlock_condition": "Hard Mode completion",
        "learning_link": None,
    },
    {
        "id": "frag_004",
        "name": "CLASSIFIED DOSSIER",
        "type": "data_fragment",
        "slot": "fragment",
        "rarity": "legendary",
        "collection_id": "data_fragments",
        "description": "Subject: SENTINEL. Origin: unknown.",
        "lore_text": "Subject: SENTINEL. Origin: unknown.",
        "unlock_condition": "Hard Mode + no hints",
        "learning_link": None,
    },
    {
        "id": "frag_005",
        "name": "PERFECT SCORE INTEL",
        "type": "data_fragment",
        "slot": "fragment",
        "rarity": "legendary",
        "collection_id": "data_fragments",
        "description": "You are being watched. Act accordingly.",
        "lore_text": "You are being watched. Act accordingly.",
        "unlock_condition": "Perfect score (100% accuracy)",
        "learning_link": None,
    },
    {
        "id": "frag_006",
        "name": "OVERWATCH BRIEF",
        "type": "data_fragment",
        "slot": "fragment",
        "rarity": "legendary",
        "collection_id": "data_fragments",
        "description": "GHOST PROTOCOL initiated. Welcome to the network.",
        "lore_text": "GHOST PROTOCOL initiated. Welcome to the network.",
        "unlock_condition": "Perfect score + Hard Mode",
        "learning_link": None,
    },
    {
        "id": "weapon_data_knife",
        "name": "Data Knife",
        "type": "weapon",
        "slot": "weapon_primary",
        "rarity": "epic",
        "visual_asset": "weapon/data_knife",
        "collection_id": "netrunner_prime",
        "description": "Combat knife with a built-in port scanner.",
        "lore_text": "Cut the cord, steal the data.",
        "learning_link": "Physical Port Security",
    },
    # --- GADGETS ---
    {
        "id": "gadget_spider_bot",
        "name": "Spider Bot",
        "type": "tool",
        "slot": "gadget",
        "rarity": "rare",
        "visual_asset": "gadget/spider_bot",
        "collection_id": "watch_dogs_legacy",
        "description": "Remote controlled bot for physical infiltration.",
        "lore_text": "Eight legs are better than two.",
        "learning_link": "Robotics Security",
    },
    {
        "id": "gadget_wifi_pineapple",
        "name": "Pineapple MKIV",
        "type": "tool",
        "slot": "gadget",
        "rarity": "uncommon",
        "visual_asset": "gadget/wifi_pineapple",
        "collection_id": "network_diver",
        "description": "Portable Wi-Fi auditing tool.",
        "lore_text": "Everyone loves free Wi-Fi.",
        "learning_link": "Rogue Access Points",
    },
    # --- HUD SKINS ---
    {
        "id": "hud_default",
        "name": "OS-1 Default",
        "type": "hud_skin",
        "slot": "hud_skin",
        "rarity": "common",
        "visual_asset": "hud/default_blue",
        "collection_id": "system_core",
        "description": "Clean, blue-tinted default interface.",
        "lore_text": "Reliable. Standard.",
        "learning_link": "User Interface Design Principles",
    },
    {
        "id": "hud_red_alert",
        "name": "Red Alert",
        "type": "hud_skin",
        "slot": "hud_skin",
        "rarity": "rare",
        "visual_asset": "hud/red_alert",
        "collection_id": "security_enforcer",
        "description": "High-contrast red interface for combat situations.",
        "lore_text": "Eyes up, Guardian.",
        "learning_link": "Alert Fatigue",
    },
    {
        "id": "hud_matrix_green",
        "name": "Matrix Flow",
        "type": "hud_skin",
        "slot": "hud_skin",
        "rarity": "epic",
        "visual_asset": "hud/matrix_green",
        "collection_id": "retro_hacker",
        "description": "Falling green code aesthetic.",
        "lore_text": "There is no spoon.",
        "learning_link": "Code Obfuscation",
    },
    # --- COMPANION SKINS ---
    {
        "id": "companion_orb",
        "name": "Floating Orb",
        "type": "companion_skin",
        "slot": "companion_skin",
        "rarity": "common",
        "visual_asset": "companion/orb_blue",
        "collection_id": "system_core",
        "description": "Standard AI visualization.",
        "lore_text": "Always watching.",
        "learning_link": "AI Ethics",
    },
    {
        "id": "companion_dogbot",
        "name": "Dogbot Sentinel",
        "type": "companion_skin",
        "slot": "companion_skin",
        "rarity": "uncommon",
        "visual_asset": "companion/dogbot_base",
        "collection_id": "system_core",
        "description": "Affectionate and sharp canine-form AI.",
        "lore_text": "Man's best friend, now with 256-bit encryption.",
        "learning_link": "Hardware Security Modules",
    },
    {
        "id": "companion_fox",
        "name": "Cyber Fox",
        "type": "companion_skin",
        "slot": "companion_skin",
        "rarity": "legendary",
        "visual_asset": "companion/cyber_fox",
        "collection_id": "wild_hunt",
        "description": "Agile, cunning AI avatar.",
        "lore_text": "What does the fox say? nothing, it's encrypted.",
        "learning_link": "Steganography",
    },
    {
        "id": "head_oracle_lens",
        "name": "Oracle Lens",
        "type": "clothing",
        "slot": "head",
        "rarity": "rare",
        "visual_asset": "head/glitch_visor",
        "collection_id": "forensic_oracle",
        "description": "A visor for reviewing evidence.",
        "lore_text": "Every trace tells a story.",
        "learning_link": "Digital Evidence"
    },
    {
        "id": "torso_oracle_coat",
        "name": "Evidence Field Coat",
        "type": "clothing",
        "slot": "torso",
        "rarity": "uncommon",
        "visual_asset": "torso/corpo_suit",
        "collection_id": "forensic_oracle",
        "description": "A field coat with sealed evidence pockets.",
        "lore_text": "Seal it before you leave.",
        "learning_link": "Chain of Custody"
    },
    {
        "id": "feet_oracle_boots",
        "name": "Scene Survey Boots",
        "type": "clothing",
        "slot": "feet",
        "rarity": "common",
        "visual_asset": "feet/rookie_boots",
        "collection_id": "forensic_oracle",
        "description": "Footwear for careful scene surveys.",
        "lore_text": "Leave the scene as you found it.",
        "learning_link": "Evidence Preservation"
    },
    {
        "id": "head_social_reader",
        "name": "Context Reader",
        "type": "clothing",
        "slot": "head",
        "rarity": "rare",
        "visual_asset": "head/neural_link_v1",
        "collection_id": "social_engineer",
        "description": "A visor for reviewing communication cues.",
        "lore_text": "Check the context before the claim.",
        "learning_link": "Social Engineering Awareness"
    },
    {
        "id": "torso_social_blazer",
        "name": "Briefing Blazer",
        "type": "clothing",
        "slot": "torso",
        "rarity": "uncommon",
        "visual_asset": "torso/corpo_suit",
        "collection_id": "social_engineer",
        "description": "A tailored jacket for security briefings.",
        "lore_text": "A clear message travels farther.",
        "learning_link": "Security Communication"
    },
    {
        "id": "legs_social_slacks",
        "name": "Briefing Slacks",
        "type": "clothing",
        "slot": "legs",
        "rarity": "common",
        "visual_asset": "legs/rookie_pants",
        "collection_id": "social_engineer",
        "description": "Everyday attire for incident briefings.",
        "lore_text": "Make it easy to ask for help.",
        "learning_link": "Incident Reporting"
    },
    {
        "id": "head_crypto_visor",
        "name": "Cipher Visor",
        "type": "clothing",
        "slot": "head",
        "rarity": "rare",
        "visual_asset": "head/glitch_visor",
        "collection_id": "crypto_guardian",
        "description": "A visor for inspecting encryption status.",
        "lore_text": "Verify before trusting.",
        "learning_link": "Cryptographic Verification"
    },
    {
        "id": "torso_crypto_jacket",
        "name": "Keykeeper Jacket",
        "type": "clothing",
        "slot": "torso",
        "rarity": "uncommon",
        "visual_asset": "torso/rookie_jacket",
        "collection_id": "crypto_guardian",
        "description": "A jacket with a protected key wallet.",
        "lore_text": "Keep keys under your control.",
        "learning_link": "Key Management"
    },
    {
        "id": "feet_crypto_boots",
        "name": "Cipher Guard Boots",
        "type": "clothing",
        "slot": "feet",
        "rarity": "common",
        "visual_asset": "feet/mag_sneakers",
        "collection_id": "crypto_guardian",
        "description": "Footwear for encrypted perimeter patrols.",
        "lore_text": "Check every boundary.",
        "learning_link": "Data Protection"
    },
]

DEFAULT_SETS: List[Dict[str, Any]] = [
    {
        "id": "rookie_ops",
        "name": "Rookie Ops Kit",
        "description": "Baseline cyber operative outfit issued at onboarding.",
    },
    {
        "id": "network_diver",
        "name": "Network Diver",
        "description": "Tools tuned for deep packet and traffic analysis.",
    },
    {
        "id": "forensic_oracle",
        "name": "Forensic Oracle",
        "description": "Equipment for evidence collection and timeline reconstruction.",
    },
    {
        "id": "social_engineer",
        "name": "Social Engineer",
        "description": "Gear focused on social signal analysis and influence.",
    },
    {
        "id": "crypto_guardian",
        "name": "Crypto Guardian",
        "description": "Defensive modules for hardened, encrypted perimeters.",
    },
    {
        "id": "midnight_ronin",
        "name": "Midnight Ronin",
        "description": "Stealth gear for urban infiltration.",
    },
    {
        "id": "netrunner_prime",
        "name": "Netrunner Prime",
        "description": "Top-tier hacking equipment.",
    },
    {
        "id": "street_samurai",
        "name": "Street Samurai",
        "description": "Combat-ready street wear.",
    },
    {
        "id": "corpo_agent",
        "name": "Corpo Agent",
        "description": "Sleek, expensive, and deadly.",
    },
    {
        "id": "watch_dogs_legacy",
        "name": "DedSec Legacy",
        "description": "Homage to the hacktivist group.",
    },
    {
        "id": "system_core",
        "name": "System Core",
        "description": "Default system appearances.",
    },
    {"id": "retro_hacker", "name": "Retro Hacker", "description": "Old school cool."},
    {
        "id": "wild_hunt",
        "name": "Wild Hunt",
        "description": "Animalistic AI representations.",
    },
    {
        "id": "data_fragments",
        "name": "Data Fragments",
        "description": "Encrypted files and classified intel recovered from missions.",
    },
    {
        "id": "security_enforcer",
        "name": "Security Enforcer",
        "description": "Response gear for locking down and policing a compromised network.",
    },
]


async def lazy_seed(db):
    try:
        # Check if the new catalog is present (items must have a non-null 'id' field)
        new_count = await db.cosmetic_items.count_documents({"id": {"$ne": None}})
        catalog_incomplete = new_count < len(DEFAULT_ITEMS)
        if catalog_incomplete:
            # Wipe old/incomplete items and re-seed the full catalog
            await db.cosmetic_items.delete_many({})
            await db.cosmetic_items.insert_many(DEFAULT_ITEMS)
            print(
                f"[items] Seeded {len(DEFAULT_ITEMS)} catalog items (replaced {new_count} old docs)"
            )

        new_set_count = await db.cosmetic_sets.count_documents({"id": {"$ne": None}})
        if catalog_incomplete or new_set_count < len(DEFAULT_SETS):
            await db.cosmetic_sets.delete_many({})
            set_docs = []
            for s in DEFAULT_SETS:
                items = [
                    i["id"] for i in DEFAULT_ITEMS if i["collection_id"] == s["id"]
                ]
                set_docs.append({**s, "items": items})
            if set_docs:
                await db.cosmetic_sets.insert_many(set_docs)
            print(f"[items] Seeded {len(set_docs)} collections")
    except Exception as e:
        print(f"Seeding error: {e}")
        pass


@router.get("")
async def list_items(db=Depends(get_db), current_user=Depends(get_current_active_user)):
    """Return catalog and ownership/equipped flags for the current user"""
    await lazy_seed(db)
    user_id = current_user["id"]
    avatar = await db.avatars.find_one({"user_id": ObjectId(user_id)})

    unlocked = set()
    equipped_ids = set()

    if avatar:
        unlocked = set(avatar.get("owned_items") or avatar.get("unlocked_items") or [])
        # Handle equipped items (dictionary of slot -> item_id)
        equipped_dict = avatar.get("equipped") or {}
        # Also check legacy fields if they exist
        if "cosmetics" in avatar:
            for v in avatar["cosmetics"].values():
                if isinstance(v, str):
                    equipped_ids.add(v)
        if "equipment" in avatar:
            for v in avatar["equipment"].values():
                if isinstance(v, str):
                    equipped_ids.add(v)

        # New equipped structure overrides legacy
        for v in equipped_dict.values():
            if isinstance(v, str):
                equipped_ids.add(v)

    items = await db.cosmetic_items.find({}).to_list(1000)
    items_payload = []

    for item in items:
        code = item.get("id")
        items_payload.append(
            {
                "id": code,
                "name": item.get("name"),
                "description": item.get("description", ""),
                "type": item.get("type"),
                "slot": item.get("slot"),
                "rarity": item.get("rarity"),
                "visual_asset": item.get("visual_asset"),
                "collection_id": item.get("collection_id"),
                "lore_text": item.get("lore_text"),
                "learning_link": item.get("learning_link"),
                "owned": code in unlocked,
                "equipped": code in equipped_ids,
                "locked_hint": "Unlock via gameplay" if code not in unlocked else None,
            }
        )

    return {"items": items_payload}


@router.get("/collections")
async def list_collections(
    db=Depends(get_db), current_user=Depends(get_current_active_user)
):
    """Return cosmetic sets with progress for the current user"""
    await lazy_seed(db)
    user_id = current_user["id"]
    avatar = await db.avatars.find_one({"user_id": ObjectId(user_id)})
    unlocked = set(
        (avatar or {}).get("owned_items") or (avatar or {}).get("unlocked_items") or []
    )

    sets = await db.cosmetic_sets.find({}).to_list(100)
    payload = []

    for s in sets:
        items = s.get("items", [])
        owned_count = sum(1 for i in items if i in unlocked)
        payload.append(
            {
                "id": s.get("id"),
                "name": s.get("name"),
                "description": s.get("description"),
                "items": items,
                "owned_count": owned_count,
                "total_count": len(items),
            }
        )
    return {"collections": payload}
