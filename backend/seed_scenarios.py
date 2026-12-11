
"""
Script to seed all five required scenarios for Readiness Evaluation.
Run with: python -m backend.seed_scenarios
"""


import asyncio
import sys

# Add parent directory to path
sys.path.insert(0, '.')

from motor.motor_asyncio import AsyncIOMotorClient
from backend.config import settings


# --- Readiness Evaluation: Five Required Scenarios ---
SCENARIOS = [
    # 1. Phishing Email Investigation (existing)
    {
        "_id": "phishing_email_investigation_2026",
        "title": "Phishing Email Investigation",
        "description": "Investigate a suspicious email in a corporate environment.",
        "type": "phishing",
        "category": "Email Security",
        "difficulty": "beginner",
        "is_active": True,
        "district": "downtown",
        "sources": [
            "https://www.cisa.gov/news-events/phishing-guidance",
            "https://www.ncsc.gov.uk/guidance/email-authentication",
            "https://www.cyber.gov.au/acsc/view-all-content/guidance/phishing"
        ],
        "chapters": [
            {
                "title": "Suspicious Email Arrival",
                "narrative": "A strange email lands in your inbox.",
                "objective": "Analyze the sender and content.",
                "evidence_items": [
                    {"id": "email_terminal", "type": "email", "subject": "Invoice Attached", "from": "finance@fakecorp.com"}
                ],
                "decision_point": {
                    "options": [
                        {"text": "Flag as phishing", "correct": True, "explanation": "Correct, sender is spoofed."},
                        {"text": "Open attachment", "correct": False, "explanation": "Incorrect, attachment is malicious."},
                        {"text": "Forward to IT", "correct": True, "explanation": "Good, IT can investigate."}
                    ]
                },
                "flavour": "You flagged the email."
            },
            {
                "title": "Server Rack Investigation",
                "narrative": "Check the server logs for unusual activity.",
                "objective": "Identify unauthorized access attempts.",
                "evidence_items": [
                    {"id": "server_rack", "type": "terminal", "hostname": "srv01", "log": "Failed login attempts from suspicious IP."}
                ],
                "decision_point": {
                    "options": [
                        {"text": "Block IP", "correct": True, "explanation": "Correct, blocking prevents further access."},
                        {"text": "Ignore logs", "correct": False, "explanation": "Incorrect, ignoring could lead to compromise."},
                        {"text": "Reset passwords", "correct": True, "explanation": "Good, passwords may be compromised."}
                    ]
                },
                "flavour": "Server secured."
            },
            {
                "title": "Colleague NPC Interview",
                "narrative": "Interview a colleague about suspicious activity.",
                "objective": "Gather information from staff.",
                "evidence_items": [
                    {"id": "colleague_npc", "type": "npc", "name": "Alex", "statement": "Saw someone accessing the server late."}
                ],
                "decision_point": {
                    "options": [
                        {"text": "Ask for details", "correct": True, "explanation": "Correct, more info helps investigation."},
                        {"text": "Dismiss statement", "correct": False, "explanation": "Incorrect, could miss key evidence."},
                        {"text": "Report to HR", "correct": True, "explanation": "Good, HR can follow up."}
                    ]
                },
                "flavour": "Interview complete."
            },
            {
                "title": "Filing Cabinet Search",
                "narrative": "Search the filing cabinet for physical evidence.",
                "objective": "Find documents related to the incident.",
                "evidence_items": [
                    {"id": "filing_cabinet", "type": "filesystem", "file": "Employee Access List"}
                ],
                "decision_point": {
                    "options": [
                        {"text": "Review access list", "correct": True, "explanation": "Correct, reveals unauthorized access."},
                        {"text": "Ignore documents", "correct": False, "explanation": "Incorrect, could miss evidence."},
                        {"text": "Shred documents", "correct": False, "explanation": "Incorrect, destroys evidence."}
                    ]
                },
                "flavour": "Documents reviewed."
            },
            {
                "title": "Final Decision",
                "narrative": "Make the final call on the incident.",
                "objective": "Choose the best course of action.",
                "evidence_items": [
                    {"id": "email_terminal", "type": "email", "subject": "Follow-up Email", "from": "security@fakecorp.com"}
                ],
                "decision_point": {
                    "options": [
                        {"text": "Escalate to authorities", "correct": True, "explanation": "Correct, incident needs escalation."},
                        {"text": "Close investigation", "correct": False, "explanation": "Incorrect, more action needed."},
                        {"text": "Monitor network", "correct": True, "explanation": "Good, ongoing monitoring is essential."}
                    ]
                },
                "flavour": "Incident response initiated."
            }
        ]
    },
    # 2. Password Security Challenge
    {
        "_id": "password_security_challenge_2026",
        "title": "Password Security Challenge",
        "description": "Test your knowledge of password hygiene and multi-factor authentication in a simulated breach scenario.",
        "type": "passwords",
        "category": "Authentication",
        "difficulty": "beginner",
        "is_active": True,
        "intro": {"visual_theme": {"background": "#1a1a2e", "accent_colors": ["#ffb347", "#00bfff"], "font_family": "monospace", "effects": ["glow", "pulse"]}},
        "tags": ["passwords", "mfa", "security"],
        "learning_objectives": ["Create strong passwords", "Enable MFA", "Recognize password reuse risks"],
        "story": {"chapters": [
            {"id": "c1", "title": "Password Leak", "text": "A major website you use has suffered a data breach.", "options": [
                {"id": "o1", "label": "Change your password", "is_correct": True, "explanation": "Changing passwords after a breach is best practice."},
                {"id": "o2", "label": "Ignore the breach", "is_correct": False, "explanation": "Ignoring puts your accounts at risk."},
                {"id": "o3", "label": "Use same password elsewhere", "is_correct": False, "explanation": "Password reuse is dangerous."}
            ]},
            {"id": "c2", "title": "MFA Prompt", "text": "Your account now requires multi-factor authentication.", "options": [
                {"id": "o1", "label": "Enable MFA", "is_correct": True, "explanation": "MFA adds a critical security layer."},
                {"id": "o2", "label": "Skip MFA", "is_correct": False, "explanation": "Skipping MFA weakens security."},
                {"id": "o3", "label": "Share MFA code", "is_correct": False, "explanation": "Never share MFA codes."}
            ]},
            {"id": "c3", "title": "Password Manager", "text": "You are prompted to use a password manager.", "options": [
                {"id": "o1", "label": "Adopt password manager", "is_correct": True, "explanation": "Managers help create and store strong passwords."},
                {"id": "o2", "label": "Write passwords on paper", "is_correct": False, "explanation": "Paper is insecure."},
                {"id": "o3", "label": "Use browser autofill only", "is_correct": False, "explanation": "Autofill is less secure than dedicated managers."}
            ]},
            {"id": "c4", "title": "Phishing Attempt", "text": "You receive a fake MFA request email.", "options": [
                {"id": "o1", "label": "Verify sender before acting", "is_correct": True, "explanation": "Always verify before responding to security prompts."},
                {"id": "o2", "label": "Enter code immediately", "is_correct": False, "explanation": "Unverified requests may be phishing."},
                {"id": "o3", "label": "Forward to friends", "is_correct": False, "explanation": "Spreading phishing increases risk."}
            ]},
            {"id": "c5", "title": "Account Recovery", "text": "You must recover an account after a lockout.", "options": [
                {"id": "o1", "label": "Use recovery email", "is_correct": True, "explanation": "Recovery emails help regain access."},
                {"id": "o2", "label": "Create new account", "is_correct": False, "explanation": "Account recovery is preferable to duplication."},
                {"id": "o3", "label": "Give up", "is_correct": False, "explanation": "Never give up on account security."}
            ]}
        ]},
        "evidence_items": ["Breach notice", "MFA prompt", "Password manager"],
        "scoring": {"max_score": 5, "per_chapter": 1},
    },
    # 3. Social Engineering Simulation
    {
        "_id": "social_engineering_sim_2026",
        "title": "Social Engineering Simulation",
        "description": "Navigate a simulated vishing and pretexting attack. Learn to spot manipulation and protect sensitive data.",
        "type": "social_engineering",
        "category": "Human Factors",
        "difficulty": "intermediate",
        "is_active": True,
        "intro": {"visual_theme": {"background": "#2e1a1a", "accent_colors": ["#ff4f4f", "#ffd700"], "font_family": "monospace", "effects": ["glitch", "pulse"]}},
        "tags": ["social engineering", "vishing", "pretexting"],
        "learning_objectives": ["Recognize vishing attempts", "Respond to pretexting", "Protect sensitive data"],
        "story": {"chapters": [
            {"id": "c1", "title": "Unknown Caller", "text": "You receive a call from someone claiming to be IT support.", "options": [
                {"id": "o1", "label": "Ask for verification", "is_correct": True, "explanation": "Always verify caller identity."},
                {"id": "o2", "label": "Share credentials", "is_correct": False, "explanation": "Never share credentials over the phone."},
                {"id": "o3", "label": "Hang up immediately", "is_correct": False, "explanation": "Hanging up may miss real support."}
            ]},
            {"id": "c2", "title": "Pretexting", "text": "The caller uses urgent language to pressure you.", "options": [
                {"id": "o1", "label": "Stay calm and question", "is_correct": True, "explanation": "Calm questioning exposes pretexting."},
                {"id": "o2", "label": "Comply quickly", "is_correct": False, "explanation": "Quick compliance is risky."},
                {"id": "o3", "label": "Transfer call", "is_correct": False, "explanation": "Transferring may spread the attack."}
            ]},
            {"id": "c3", "title": "Sensitive Request", "text": "The caller asks for sensitive data.", "options": [
                {"id": "o1", "label": "Refuse and report", "is_correct": True, "explanation": "Refusing and reporting is best practice."},
                {"id": "o2", "label": "Provide data", "is_correct": False, "explanation": "Never provide sensitive data."},
                {"id": "o3", "label": "Ask for callback number", "is_correct": False, "explanation": "Attackers may provide fake numbers."}
            ]},
            {"id": "c4", "title": "Colleague Targeted", "text": "A colleague receives a similar call.", "options": [
                {"id": "o1", "label": "Warn your colleague", "is_correct": True, "explanation": "Warning others prevents further compromise."},
                {"id": "o2", "label": "Ignore it", "is_correct": False, "explanation": "Ignoring puts others at risk."},
                {"id": "o3", "label": "Forward call", "is_correct": False, "explanation": "Forwarding may escalate the attack."}
            ]},
            {"id": "c5", "title": "Debrief", "text": "You reflect on the incident and lessons learned.", "options": [
                {"id": "o1", "label": "Share experience", "is_correct": True, "explanation": "Sharing helps others recognize attacks."},
                {"id": "o2", "label": "Forget about it", "is_correct": False, "explanation": "Forgetting misses learning opportunities."},
                {"id": "o3", "label": "Blame IT", "is_correct": False, "explanation": "Blame is not constructive."}
            ]}
        ]},
        "evidence_items": ["Caller ID", "Incident report", "Colleague testimony"],
        "scoring": {"max_score": 5, "per_chapter": 1},
    },
    # 4. Privacy & Data Protection
    {
        "_id": "privacy_data_protection_2026",
        "title": "Privacy & Data Protection",
        "description": "Apply GDPR and data minimisation principles in a simulated data request scenario.",
        "type": "privacy",
        "category": "Compliance",
        "difficulty": "intermediate",
        "is_active": True,
        "intro": {"visual_theme": {"background": "#1a2e1a", "accent_colors": ["#00ff99", "#ffd700"], "font_family": "monospace", "effects": ["pulse", "glow"]}},
        "tags": ["privacy", "gdpr", "data minimisation"],
        "learning_objectives": ["Apply GDPR principles", "Minimise data collection", "Respond to data requests"],
        "story": {"chapters": [
            {"id": "c1", "title": "Data Request", "text": "A customer requests all data your company holds on them.", "options": [
                {"id": "o1", "label": "Verify identity", "is_correct": True, "explanation": "Identity verification is required by GDPR."},
                {"id": "o2", "label": "Send all data immediately", "is_correct": False, "explanation": "Unverified disclosure is a violation."},
                {"id": "o3", "label": "Ignore request", "is_correct": False, "explanation": "Ignoring is non-compliant."}
            ]},
            {"id": "c2", "title": "Data Minimisation", "text": "You review the data held on the customer.", "options": [
                {"id": "o1", "label": "Delete unnecessary data", "is_correct": True, "explanation": "Minimisation is a GDPR principle."},
                {"id": "o2", "label": "Keep all data", "is_correct": False, "explanation": "Keeping unnecessary data is non-compliant."},
                {"id": "o3", "label": "Export everything", "is_correct": False, "explanation": "Exporting all data may breach minimisation."}
            ]},
            {"id": "c3", "title": "Legal Review", "text": "Legal team reviews your response.", "options": [
                {"id": "o1", "label": "Document actions", "is_correct": True, "explanation": "Documentation is required for compliance."},
                {"id": "o2", "label": "Skip documentation", "is_correct": False, "explanation": "Skipping is non-compliant."},
                {"id": "o3", "label": "Delete all records", "is_correct": False, "explanation": "Deleting all records may violate retention policies."}
            ]},
            {"id": "c4", "title": "Customer Follow-up", "text": "Customer requests clarification on data use.", "options": [
                {"id": "o1", "label": "Explain data use", "is_correct": True, "explanation": "Transparency is a GDPR requirement."},
                {"id": "o2", "label": "Refuse to answer", "is_correct": False, "explanation": "Refusal is non-compliant."},
                {"id": "o3", "label": "Provide incomplete info", "is_correct": False, "explanation": "Incomplete info is non-compliant."}
            ]},
            {"id": "c5", "title": "Audit", "text": "An audit reviews your data handling.", "options": [
                {"id": "o1", "label": "Pass audit", "is_correct": True, "explanation": "Compliance ensures audit success."},
                {"id": "o2", "label": "Fail audit", "is_correct": False, "explanation": "Non-compliance leads to failure."},
                {"id": "o3", "label": "Hide evidence", "is_correct": False, "explanation": "Hiding evidence is illegal."}
            ]}
        ]},
        "evidence_items": ["Data request", "Audit report", "Legal memo"],
        "scoring": {"max_score": 5, "per_chapter": 1},
    },
    # 5. Network Security Fundamentals
    {
        "_id": "network_security_fundamentals_2026",
        "title": "Network Security Fundamentals",
        "description": "Configure firewall rules and analyze packets in a simulated network defense scenario.",
        "type": "network_security",
        "category": "Network",
        "difficulty": "advanced",
        "is_active": True,
        "intro": {"visual_theme": {"background": "#1a1a2e", "accent_colors": ["#00ffcc", "#ff00ff"], "font_family": "monospace", "effects": ["scanlines", "glow"]}},
        "tags": ["network", "firewall", "packet analysis"],
        "learning_objectives": ["Configure firewall rules", "Analyze network packets", "Respond to network threats"],
        "story": {"chapters": [
            {"id": "c1", "title": "Firewall Breach", "text": "A suspicious connection is detected on the network.", "options": [
                {"id": "o1", "label": "Block IP address", "is_correct": True, "explanation": "Blocking stops the threat."},
                {"id": "o2", "label": "Ignore alert", "is_correct": False, "explanation": "Ignoring may allow compromise."},
                {"id": "o3", "label": "Disable firewall", "is_correct": False, "explanation": "Disabling exposes the network."}
            ]},
            {"id": "c2", "title": "Packet Analysis", "text": "Analyze a suspicious packet capture.", "options": [
                {"id": "o1", "label": "Identify malicious payload", "is_correct": True, "explanation": "Identifying payloads is key to defense."},
                {"id": "o2", "label": "Ignore packet", "is_correct": False, "explanation": "Ignoring may miss threats."},
                {"id": "o3", "label": "Forward to all devices", "is_correct": False, "explanation": "Spreading packets is dangerous."}
            ]},
            {"id": "c3", "title": "Rule Configuration", "text": "You must update firewall rules.", "options": [
                {"id": "o1", "label": "Add allow/deny rules", "is_correct": True, "explanation": "Proper rules control traffic."},
                {"id": "o2", "label": "Allow all traffic", "is_correct": False, "explanation": "Allowing all is insecure."},
                {"id": "o3", "label": "Delete all rules", "is_correct": False, "explanation": "Deleting rules removes protection."}
            ]},
            {"id": "c4", "title": "Incident Response", "text": "Respond to a detected intrusion.", "options": [
                {"id": "o1", "label": "Isolate affected device", "is_correct": True, "explanation": "Isolation limits spread."},
                {"id": "o2", "label": "Do nothing", "is_correct": False, "explanation": "Inaction allows further compromise."},
                {"id": "o3", "label": "Announce breach publicly", "is_correct": False, "explanation": "Premature disclosure may cause panic."}
            ]},
            {"id": "c5", "title": "Post-Incident Review", "text": "Review logs and update policies.", "options": [
                {"id": "o1", "label": "Update policies", "is_correct": True, "explanation": "Policy updates prevent recurrence."},
                {"id": "o2", "label": "Ignore review", "is_correct": False, "explanation": "Ignoring misses learning."},
                {"id": "o3", "label": "Delete logs", "is_correct": False, "explanation": "Logs are critical for forensics."}
            ]}
        ]},
        "evidence_items": ["Firewall logs", "Packet capture", "Incident report"],
        "scoring": {"max_score": 5, "per_chapter": 1},
    },
]

async def seed_all_scenarios():
    client = AsyncIOMotorClient(settings.MONGODB_URL)
    db = client[settings.MONGODB_DB_NAME]
    # Remove all scenarios with these IDs
    await db.scenarios.delete_many({"_id": {"$in": [s["_id"] for s in SCENARIOS]}})
    print("Cleared existing scenarios...")
    # Insert all scenarios
    await db.scenarios.insert_many(SCENARIOS)
    print("Seeded all scenarios.")
    client.close()

if __name__ == "__main__":
    asyncio.run(seed_all_scenarios())
