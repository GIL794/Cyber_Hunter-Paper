"""
Seed additional scenarios for the Cyber_Hunter platform.
Tier 2 content expansion for release readiness.
"""

import asyncio
from motor.motor_asyncio import AsyncIOMotorClient
try:
    from backend.config import settings
except ImportError:
    # Use environment vars if running standalone without proper package structure
    import os
    class Settings:
        MONGODB_URL = os.getenv("MONGODB_URL", "")
        MONGODB_DB_NAME = os.getenv("MONGODB_DB_NAME", "cyber_hunter_test")
    settings = Settings()

async def seed_additional():
    client = AsyncIOMotorClient(settings.MONGODB_URL)
    db = client[settings.MONGODB_DB_NAME]
    
    scenarios = [
        {
            "_id": "password_security_fundamentals_2026",
            "scenario_id": "password_security_fundamentals_2026",
            "title": "Password Security Fundamentals",
            "description": "Master the art of creating uncrackable passwords and managing them securely using modern tools and techniques.",
            "type": "passwords",
            "difficulty": "beginner",
            "is_active": True,
            "xp_reward": 150,
            "chapters": [
                {
                    "id": 1,
                    "title": "The Strength Paradox",
                    "text": "Your current password is 'P@ssw0rd123'. How do you rate its security?",
                    "options": [
                        {"id": "a", "text": "Extremely Secure - It has symbols and numbers", "correct": False, "points": 0, "explanation": "Common substitutions like '@' for 'a' are easily guessed by modern cracking tools."},
                        {"id": "b", "text": "Insecure - It uses a common word and pattern", "correct": True, "points": 30, "explanation": "Predictable patterns are the first things attackers try."}
                    ],
                    "evidence_items": [
                        {"id": "pw_policy", "type": "terminal", "output": "Password policy: min 12 chars, mix case, numbers, symbols. Common patterns prohibited."},
                        {"id": "pw_audit", "type": "filesystem", "listing": "Recent breach DB: P@ssw0rd123 seen in 47,000+ leaks"}
                    ]
                }
            ]
        },
        {
            "_id": "social_engineering_defense_2026",
            "scenario_id": "social_engineering_defense_2026",
            "title": "Social Engineering Defense",
            "description": "Learn to spot the psychological triggers used by attackers to manipulate people into giving up sensitive information.",
            "type": "social_engineering",
            "difficulty": "intermediate",
            "is_active": True,
            "xp_reward": 250,
            "chapters": [
                {
                    "id": 1,
                    "title": "The Urgent Request",
                    "text": "Someone calling from 'Global IT' asks for your temporary token to 'fix a critical server issue' for you immediately.",
                    "options": [
                        {"id": "a", "text": "Provide the token to avoid downtime", "correct": False, "points": 0, "explanation": "Legitimate IT will never ask for your authentication tokens."},
                        {"id": "b", "text": "Verify the identity and report as suspicious", "correct": True, "points": 50, "explanation": "Always verify through official, out-of-band channels."}
                    ],
                    "evidence_items": [
                        {"id": "call_log", "type": "terminal", "output": "Call from +1-555-0123. Caller ID spoofed. Duration: 2m 34s"},
                        {"id": "it_policy", "type": "npc", "npcName": "IT Policy", "dialogue": "IT will never ask for passwords or tokens via phone. Verify via ticket system."}
                    ]
                }
            ]
        },
        {
            "_id": "network_perimeter_guard_2026",
            "scenario_id": "network_perimeter_guard_2026",
            "title": "Network Perimeter Guard",
            "description": "Understand how firewalls and network segmentation protect organizations from external threats.",
            "type": "network_security",
            "difficulty": "advanced",
            "is_active": True,
            "xp_reward": 400,
            "chapters": [
                {
                    "id": 1,
                    "title": "Firewall Ruleset",
                    "text": "You are auditing a firewall. You see a rule: 'ALLOW ALL FROM ANY TO INTERNAL'. Is this safe?",
                    "options": [
                        {"id": "a", "text": "Yes, it ensures connectivity", "correct": False, "points": 0, "explanation": "This rule allows any external source to reach your sensitive internal network."},
                        {"id": "b", "text": "No, it violates the Principle of Least Privilege", "correct": True, "points": 80, "explanation": "Only specifically required traffic should be permitted."}
                    ],
                    "evidence_items": [
                        {"id": "fw_rules", "type": "terminal", "output": "Rule 1: ALLOW ALL FROM ANY TO INTERNAL\nRule 2: DENY 10.0.0.0/8\nRule 3: LOG 0.0.0.0/0"}
                    ]
                },
                {
                    "id": 2,
                    "title": "Segmentation Policy",
                    "text": "A network is segmented into VLANs. What is the main security benefit?",
                    "options": [
                        {"id": "a", "text": "Limits lateral movement of attackers", "correct": True, "points": 80, "explanation": "Segmentation restricts access between network zones."},
                        {"id": "b", "text": "Increases broadcast traffic", "correct": False, "points": 0, "explanation": "Segmentation actually reduces unnecessary broadcast traffic."}
                    ],
                    "evidence_items": [
                        {"id": "vlan_diagram", "type": "image", "output": "VLAN segmentation diagram"}
                    ]
                },
                {
                    "id": 3,
                    "title": "Firewall Logging",
                    "text": "Why is it important to log firewall activity?",
                    "options": [
                        {"id": "a", "text": "To detect suspicious activity and audit changes", "correct": True, "points": 80, "explanation": "Logs help identify attacks and misconfigurations."},
                        {"id": "b", "text": "To slow down the firewall", "correct": False, "points": 0, "explanation": "Logging does not intentionally slow down firewalls."}
                    ],
                    "evidence_items": [
                        {"id": "log_sample", "type": "terminal", "output": "[2026-03-25 10:00] DENY 192.168.1.100 -> 10.0.0.5 PORT 22"}
                    ]
                },
                {
                    "id": 4,
                    "title": "Default Deny Principle",
                    "text": "What is the safest default firewall policy?",
                    "options": [
                        {"id": "a", "text": "Deny all, allow only required traffic", "correct": True, "points": 80, "explanation": "Default deny minimizes attack surface."},
                        {"id": "b", "text": "Allow all, block only known threats", "correct": False, "points": 0, "explanation": "Allow all exposes the network to unknown threats."}
                    ],
                    "evidence_items": [
                        {"id": "policy_doc", "type": "filesystem", "listing": "Firewall Policy: Default Deny. Exceptions: HTTP, HTTPS, SSH."}
                    ]
                },
                {
                    "id": 5,
                    "title": "Network Address Translation (NAT)",
                    "text": "What is the primary purpose of NAT in firewalls?",
                    "options": [
                        {"id": "a", "text": "Hide internal IP addresses from external networks", "correct": True, "points": 80, "explanation": "NAT masks internal network structure."},
                        {"id": "b", "text": "Increase network speed", "correct": False, "points": 0, "explanation": "NAT is not designed to increase speed."}
                    ],
                    "evidence_items": [
                        {"id": "nat_example", "type": "terminal", "output": "Source: 10.0.0.10 -> 203.0.113.5 (NAT applied)"}
                    ]
                }
            ]
        },
        {
            "_id": "privacy_protect_2026",
            "scenario_id": "privacy_protect_2026",
            "title": "Data Privacy & Protection",
            "description": "Learn how to handle personal data responsibly and comply with global privacy regulations.",
            "type": "privacy",
            "difficulty": "beginner",
            "is_active": True,
            "xp_reward": 200,
            "chapters": [
                {
                    "id": 1,
                    "title": "Public WiFi Risks",
                    "text": "You are at a cafe and need to access your bank account. Public WiFi is available.",
                    "options": [
                        {"id": "a", "text": "Use a VPN before connect", "correct": True, "points": 40, "explanation": "VPNs encrypt your traffic, protecting it on untrusted networks."},
                        {"id": "b", "text": "Just login quickly", "correct": False, "points": 0, "explanation": "Public WiFi can be intercepted by 'Man-in-the-Middle' attacks."}
                    ],
                    "evidence_items": [
                        {"id": "wifi_info", "type": "terminal", "output": "Network: Cafe_Guest. Encryption: None. Protocol: WPA2-Open"},
                        {"id": "vpn_guide", "type": "filesystem", "listing": "VPN setup guide: Always enable VPN on public networks before accessing sensitive services."}
                    ]
                }
            ]
        }
    ]
    
    for s in scenarios:
        db.scenarios.replace_one({"_id": s["_id"]}, s, upsert=True)
    
    print(f"Successfully seeded {len(scenarios)} additional scenarios.")

if __name__ == "__main__":
    asyncio.run(seed_additional())
