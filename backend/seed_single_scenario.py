"""
Script to seed THE SINGLE phishing email investigation scenario
This is the only scenario for the single-scenario demo platform
Run with: python -m backend.seed_single_scenario
"""

import asyncio
import sys
from datetime import datetime, timezone

# Add parent directory to path
sys.path.insert(0, '.')

from motor.motor_asyncio import AsyncIOMotorClient
from backend.config import settings

async def seed_single_scenario():
    """Seed database with THE single phishing email investigation scenario"""
    # Connect to database
    client = AsyncIOMotorClient(settings.MONGODB_URL)
    db = client[settings.MONGODB_DB_NAME]
    
    # Clear only the phishing scenario to avoid wiping scenarios from seed_scenarios.py
    await db.scenarios.delete_many({"_id": "phishing_email_investigation_2026"})
    print("Cleared existing phishing scenario...")
    
    print("Creating THE phishing email investigation scenario...")
    
    scenario = {
        "_id": "phishing_email_investigation_2026",
        "title": "Phishing Email Investigation",
        "description": "An urgent email has arrived in your inbox claiming to be from your company's IT department. Your task is to investigate this email, identify potential phishing indicators, and take appropriate action. This hands-on scenario will test your ability to analyze email headers, recognize social engineering tactics, and follow proper cybersecurity protocols.",
        "type": "phishing",
        "category": "Email Security",
        "difficulty": "beginner",
        "is_active": True,
        "intro": {
            "visual_theme": {
                "background": "#0a0e27",
                "accent_colors": ["#00ffcc", "#ff00ff", "#ffff00"],
                "font_family": "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
                "effects": ["scanlines", "glitch", "pulsing_glow"]
            },
            "nodes": [
                {
                    "id": "intro-1",
                    "title": "Wake-up Protocol",
                    "character": {"name": "Sentinel", "role": "AI Companion"},
                    "dialogue": [
                        {"speaker": "Sentinel", "text": "Boot sequence complete. Cyber-Operative online."},
                        {"speaker": "Sentinel", "text": "Mission briefing incoming... decrypting channel."}
                    ],
                    "text": "You are a cyber operative on call. A breach may be in progress.",
                    "choices": [
                        {
                            "id": "scan",
                            "label": "Run system scan",
                            "next": "intro-2-scan",
                            "skill_check": {
                                "skill": "Network Analysis",
                                "skill_id": "network_analysis",
                                "difficulty": 10
                            },
                            "rewards": {"xp": 10}
                        },
                        {
                            "id": "brief",
                            "label": "Request mission briefing",
                            "next": "intro-2-brief",
                            "skill_check": {
                                "skill": "Intelligence",
                                "skill_id": "threat_intelligence",
                                "difficulty": 5
                            },
                            "rewards": {"xp": 5}
                        }
                    ]
                },
                {
                    "id": "intro-2-scan",
                    "title": "System Scan",
                    "character": {"name": "Sentinel", "role": "AI Companion"},
                    "dialogue": [
                        {"speaker": "Sentinel", "text": "Scanning... Anomalous traffic detected on port 443."},
                        {"speaker": "Sentinel", "text": "Source IP masked. Signature matches known phishing botnets."}
                    ],
                    "text": "Your scan reveals a potential infiltration attempt targeting the email gateway.",
                    "choices": [
                        {
                            "id": "analyze_traffic",
                            "label": "Analyze traffic patterns",
                            "next": "intro-3-analysis",
                            "skill_check": {
                                "skill": "Packet Analysis",
                                "skill_id": "packet_analysis",
                                "difficulty": 15
                            },
                            "rewards": {"xp": 20}
                        },
                        {
                            "id": "trace_source",
                            "label": "Attempt to trace source",
                            "next": "intro-3-trace",
                            "skill_check": {
                                "skill": "Trace Route",
                                "skill_id": "network_tracing",
                                "difficulty": 20
                            },
                            "rewards": {"xp": 25}
                        }
                    ]
                },
                {
                    "id": "intro-2-brief",
                    "title": "Mission Briefing",
                    "character": {"name": "Handler", "role": "Mission Control"},
                    "dialogue": [
                        {"speaker": "Handler", "text": "We intercepted a suspicious email. Potential phishing campaign detected."},
                        {"speaker": "Handler", "text": "Target: Finance Department. Payload: Unknown."}
                    ],
                    "text": "The briefing dossier loads. It contains headers and a suspicious link.",
                    "choices": [
                        {
                            "id": "review_headers",
                            "label": "Review email headers",
                            "next": "intro-3-analysis",
                            "skill_check": {
                                "skill": "Email Security",
                                "skill_id": "email_security",
                                "difficulty": 10
                            },
                            "rewards": {"xp": 15}
                        },
                        {
                            "id": "sandbox_link",
                            "label": "Sandbox the link",
                            "next": "intro-3-trace",
                            "skill_check": {
                                "skill": "Malware Analysis",
                                "skill_id": "malware_analysis",
                                "difficulty": 15
                            },
                            "rewards": {"xp": 20}
                        }
                    ]
                },
                {
                    "id": "intro-3-analysis",
                    "title": "Deep Analysis",
                    "character": {"name": "Sentinel", "role": "AI Companion"},
                    "dialogue": [
                        {"speaker": "Sentinel", "text": "Headers indicate spoofing. DKIM signature invalid."},
                        {"speaker": "Sentinel", "text": "This confirms a social engineering attack vector."}
                    ],
                    "text": "You have confirmed the threat nature. Now to containment.",
                    "choices": [
                        {
                            "id": "prepare_containment",
                            "label": "Prepare containment protocols",
                            "next": "intro-4",
                            "skill_check": {
                                "skill": "Incident Response",
                                "skill_id": "incident_response",
                                "difficulty": 15
                            },
                            "rewards": {"xp": 20}
                        },
                        {
                            "id": "alert_team",
                            "label": "Alert security team",
                            "next": "intro-4",
                            "skill_check": {
                                "skill": "Communication",
                                "skill_id": "security_communication",
                                "difficulty": 5
                            },
                            "rewards": {"xp": 10}
                        }
                    ]
                },
                {
                    "id": "intro-3-trace",
                    "title": "Trace Complete",
                    "character": {"name": "Sentinel", "role": "AI Companion"},
                    "dialogue": [
                        {"speaker": "Sentinel", "text": "Trace led to a known C2 server. Connection terminated."},
                        {"speaker": "Sentinel", "text": "We have enough evidence to proceed with the investigation."}
                    ],
                    "text": "The digital trail is fresh. You are ready to engage.",
                    "choices": [
                        {
                            "id": "engage_defenses",
                            "label": "Engage active defenses",
                            "next": "intro-4",
                            "skill_check": {
                                "skill": "Defense Systems",
                                "skill_id": "defense_systems",
                                "difficulty": 20
                            },
                            "rewards": {"xp": 30}
                        },
                        {
                            "id": "log_evidence",
                            "label": "Log evidence and proceed",
                            "next": "intro-4",
                            "skill_check": {
                                "skill": "Forensics",
                                "skill_id": "forensics",
                                "difficulty": 10
                            },
                            "rewards": {"xp": 15}
                        }
                    ]
                },
                {
                    "id": "intro-4",
                    "title": "Deployment",
                    "text": "Initiating mission. Stay undetected. Protect digital footprints.",
                    "choices": []
                }
            ]
        },
        
        "learning_objectives": [
            "Identify common phishing email characteristics and red flags",
            "Analyze email headers to verify sender authenticity",
            "Recognize malicious links and attachments",
            "Follow proper incident response procedures",
            "Apply Bloom's taxonomy levels: Remember, Understand, Apply, Analyze"
        ],
        
        "prerequisites": [],
        "skills_taught": [
            "email_analysis",
            "threat_detection", 
            "header_analysis",
            "url_inspection",
            "incident_response"
        ],
        
        "story": {
            "introduction": "You arrive at work on a Monday morning and check your email. Among the usual messages, you notice an urgent email from what appears to be your company's IT department. The subject line reads: 'URGENT: Account Security Verification Required - Act Now!' Something about the email seems suspicious...",
            
            "background": "Your company has recently conducted cybersecurity awareness training, and employees have been warned about an increase in phishing attempts. The security team has emphasized the importance of verifying sender authenticity and never clicking suspicious links without proper verification.",
            
            "objective": "Investigate the suspicious email, identify phishing indicators, analyze the technical evidence, and take appropriate action to protect your account and report the threat.",
            
            "conclusion_success": "Excellent work! You successfully identified all the phishing indicators, properly analyzed the email headers, and followed the correct incident response procedure. By reporting this to the security team, you've helped protect not just your own account but potentially the entire organization. Your vigilance and analytical skills demonstrate strong cybersecurity awareness.",
            
            "conclusion_failure": "Unfortunately, you missed some critical phishing indicators. In a real-world scenario, this could have led to credential theft or malware infection. Review the feedback provided, learn from the mistakes, and remember: when in doubt, always verify through official channels before taking action on suspicious emails."
        },
        
        "content": {
            "decision_points": [
                {
                    "chapter": 0,
                    "title": "Initial Email Assessment",
                    "description": "You're looking at an email in your inbox. The subject line reads: 'URGENT: Account Security Verification Required - Act Now!' The email claims to be from IT Support (itsupport@company-secure.com) and states that your account will be suspended in 2 hours unless you verify your credentials by clicking a link. The email uses urgent language and has a professional-looking logo.",
                    "question": "What should be your FIRST action when receiving this type of email?",
                    "options": [
                        {
                            "option_id": "A",
                            "text": "Click the link immediately to avoid account suspension",
                            "consequences": "Clicking suspicious links without verification is dangerous",
                            "points": -20,
                            "correct": False,
                            "explanation": "Never click links in suspicious emails without verification. Urgency is a common phishing tactic designed to bypass your critical thinking. Always verify through official channels first."
                        },
                        {
                            "option_id": "B",
                            "text": "Reply to the email asking for more information",
                            "consequences": "Engaging with potential phishers confirms your email is active",
                            "points": -10,
                            "correct": False,
                            "explanation": "Replying to suspicious emails confirms your email address is active and monitored, making you a target for more attacks. It's better to verify through official channels."
                        },
                        {
                            "option_id": "C",
                            "text": "Check the sender's email address carefully and look for red flags",
                            "consequences": "Good! You're starting with proper verification procedures",
                            "points": 25,
                            "correct": True,
                            "explanation": "Excellent first step! Carefully examining the sender's email address is crucial. Phishing emails often use addresses that look similar to legitimate ones but have subtle differences like misspellings or different domains."
                        },
                        {
                            "option_id": "D",
                            "text": "Delete the email immediately without investigating",
                            "consequences": "While cautious, you missed an opportunity to report and learn",
                            "points": 5,
                            "correct": False,
                            "explanation": "While deleting is safer than clicking, it's better to investigate and report phishing attempts so your security team can protect others and track threat patterns."
                        }
                    ],
                    "time_limit": None,
                    "hint_available": True,
                    "hint_text": "Think about what information would help you verify if this email is legitimate. What details can you check without interacting with the email content?"
                },
                {
                    "chapter": 1,
                    "title": "Email Header Analysis",
                    "description": "You decide to examine the email headers. You right-click the email and select 'View Message Source'. The headers reveal: From: 'IT Support <itsupport@company-secure.com>', Reply-To: 'reply@ph1sh1ng-svr.xyz', Return-Path: '<bounce@suspicious-domain.net>', and several SPF/DKIM authentication failures. Your company's actual IT department uses '@yourcompany.com' domain.",
                    "question": "What do these email headers tell you about the email's authenticity?",
                    "options": [
                        {
                            "option_id": "A",
                            "text": "The email is legitimate because it has a professional-looking From address",
                            "consequences": "You've been deceived by email spoofing",
                            "points": -15,
                            "correct": False,
                            "explanation": "The 'From' address can be easily spoofed. Look deeper at the Reply-To and Return-Path addresses, which reveal the true origin. Also note the SPF/DKIM failures - these are authentication mechanisms designed to prevent spoofing."
                        },
                        {
                            "option_id": "B",
                            "text": "The Reply-To and Return-Path addresses don't match the From address - this is suspicious",
                            "consequences": "Excellent analysis! You've identified a major red flag",
                            "points": 30,
                            "correct": True,
                            "explanation": "Perfect analysis! Legitimate emails should have consistent From, Reply-To, and Return-Path addresses all from the same domain. The mismatch, especially with the obviously suspicious 'ph1sh1ng-svr.xyz' domain, is a clear indicator of phishing."
                        },
                        {
                            "option_id": "C",
                            "text": "The headers are too technical to understand - just trust the From address",
                            "consequences": "Avoiding technical details left you vulnerable",
                            "points": -10,
                            "correct": False,
                            "explanation": "Understanding email headers is a crucial skill for identifying phishing. While they can be technical, the key indicators (domain mismatches, authentication failures) are learnable and essential for cybersecurity awareness."
                        },
                        {
                            "option_id": "D",
                            "text": "SPF/DKIM failures indicate authentication problems - this email failed security checks",
                            "consequences": "Great! You understand email authentication mechanisms",
                            "points": 30,
                            "correct": True,
                            "explanation": "Excellent! SPF (Sender Policy Framework) and DKIM (DomainKeys Identified Mail) are authentication mechanisms that verify the sender's legitimacy. Failures indicate the email didn't come from who it claims to be from."
                        }
                    ],
                    "time_limit": 180,
                    "hint_available": True,
                    "hint_text": "Compare the domains in the From, Reply-To, and Return-Path fields. Do they all match your company's domain? What do authentication failures mean?"
                },
                {
                    "chapter": 2,
                    "title": "URL Analysis",
                    "description": "You hover over the 'Verify Your Account' button in the email (without clicking) and examine the destination URL. Your browser's status bar shows: 'http://company-verify-account.suspicious-domain.xyz/login.php?user=redirect&token=malicious'. Your company's actual website is 'https://portal.yourcompany.com'.",
                    "question": "What security concerns do you identify with this URL?",
                    "options": [
                        {
                            "option_id": "A",
                            "text": "The URL uses HTTP instead of HTTPS - no encryption",
                            "consequences": "Good catch! This is one security concern",
                            "points": 15,
                            "correct": True,
                            "explanation": "Correct! Legitimate corporate login pages always use HTTPS (encrypted connection). HTTP is unencrypted and indicates either poor security or malicious intent. However, this isn't the only issue with this URL."
                        },
                        {
                            "option_id": "B",
                            "text": "The domain doesn't match the company's official domain",
                            "consequences": "Critical observation! This is a major red flag",
                            "points": 30,
                            "correct": True,
                            "explanation": "Excellent! The domain 'suspicious-domain.xyz' has nothing to do with your company. Phishers often register domains that look similar to legitimate ones (typosquatting) or use completely different domains hoping you won't check."
                        },
                        {
                            "option_id": "C",
                            "text": "The URL parameters include suspicious terms like 'redirect' and 'malicious'",
                            "consequences": "Very observant! These are concerning indicators",
                            "points": 20,
                            "correct": True,
                            "explanation": "Great attention to detail! While parameters like 'redirect' can be legitimate, seeing 'malicious' in a URL is extremely suspicious. Phishers sometimes leave debugging parameters in their URLs."
                        },
                        {
                            "option_id": "D",
                            "text": "The URL looks fine - it mentions the company name",
                            "consequences": "You've been fooled by a common phishing tactic",
                            "points": -20,
                            "correct": False,
                            "explanation": "Phishers often include legitimate company names in their malicious URLs to make them appear trustworthy. Always check the actual domain (the part before the first '/') - in this case 'suspicious-domain.xyz' - not just words that appear in the URL."
                        }
                    ],
                    "time_limit": 120,
                    "hint_available": True,
                    "hint_text": "Look at three things: 1) Is it HTTP or HTTPS? 2) What is the actual domain name (before the first '/')? 3) What does the URL path contain?"
                },
                {
                    "chapter": 3,
                    "title": "Social Engineering Tactics Analysis",
                    "description": "Reviewing the email's content, you notice several persuasion tactics: 'URGENT' in the subject line, a countdown timer ('2 hours remaining'), warning about account suspension, a threat of lost access to important files, and a message saying 'This is an automated security measure - do not reply to this email.' The email also includes what looks like your company's logo and formatting.",
                    "question": "Which social engineering tactics is this email using to manipulate you?",
                    "options": [
                        {
                            "option_id": "A",
                            "text": "Urgency and fear (account suspension, time pressure)",
                            "consequences": "Correct! These are classic social engineering tactics",
                            "points": 25,
                            "correct": True,
                            "explanation": "Excellent identification! Creating urgency and fear are primary social engineering tactics. They're designed to trigger emotional responses that bypass logical thinking, pressuring you to act quickly without proper verification."
                        },
                        {
                            "option_id": "B",
                            "text": "Authority (appearing to be from IT department with official branding)",
                            "consequences": "Right! Impersonating authority is a key phishing tactic",
                            "points": 25,
                            "correct": True,
                            "explanation": "Spot on! Phishers impersonate authority figures (IT departments, executives, banks) because people are conditioned to comply with authority. Using legitimate-looking logos and formatting reinforces this false authority."
                        },
                        {
                            "option_id": "C",
                            "text": "Isolation ('do not reply' discourages verification through official channels)",
                            "consequences": "Insightful analysis! This prevents you from discovering the fraud",
                            "points": 20,
                            "correct": True,
                            "explanation": "Great insight! By instructing you not to reply or contact anyone, the phisher is trying to prevent you from verifying through legitimate channels. This isolation tactic is very effective at keeping victims from discovering the fraud."
                        },
                        {
                            "option_id": "D",
                            "text": "None - the email is just providing helpful information",
                            "consequences": "You've missed multiple manipulation tactics",
                            "points": -25,
                            "correct": False,
                            "explanation": "This email is using multiple sophisticated social engineering tactics: urgency, fear, authority, and isolation. Recognizing these manipulation techniques is crucial for identifying phishing attempts."
                        }
                    ],
                    "time_limit": None,
                    "hint_available": True,
                    "hint_text": "Think about how the email makes you feel and what actions it's pushing you to take. What emotions is it trying to trigger? What is it trying to prevent you from doing?"
                },
                {
                    "chapter": 4,
                    "title": "Appropriate Response Action",
                    "description": "You've now thoroughly analyzed the email and identified multiple phishing indicators: suspicious sender domains, failed authentication, malicious URL, and social engineering tactics. You're confident this is a phishing attempt targeting your organization.",
                    "question": "What is the BEST course of action now?",
                    "options": [
                        {
                            "option_id": "A",
                            "text": "Forward the email to your company's security team/phishing report address",
                            "consequences": "Excellent! This is the proper incident response procedure",
                            "points": 35,
                            "correct": True,
                            "explanation": "Perfect response! Reporting phishing attempts to your security team serves multiple purposes: it helps protect other employees, allows the security team to track threats, may enable blocking of malicious domains/IPs, and contributes to security awareness metrics. This is textbook incident response."
                        },
                        {
                            "option_id": "B",
                            "text": "Delete the email and move on with your day",
                            "consequences": "Safe but incomplete - you should report it",
                            "points": 10,
                            "correct": False,
                            "explanation": "While deleting keeps you safe, failing to report means other employees remain at risk and your security team can't take defensive actions. Reporting is a shared responsibility in organizational cybersecurity."
                        },
                        {
                            "option_id": "C",
                            "text": "Reply to warn the sender they've been compromised",
                            "consequences": "Bad idea - never engage with phishers",
                            "points": -15,
                            "correct": False,
                            "explanation": "Never engage with suspected phishers. The 'sender' is the attacker, not a compromised account. Replying confirms your email is active and monitored, making you a more valuable target for future attacks."
                        },
                        {
                            "option_id": "D",
                            "text": "Post about it on social media to warn others",
                            "consequences": "Poor choice - this could violate security policies",
                            "points": -10,
                            "correct": False,
                            "explanation": "Publicly sharing security incidents can violate company policies and may provide valuable information to attackers about your organization's security posture. Always follow internal reporting procedures first."
                        }
                    ],
                    "time_limit": None,
                    "hint_available": True,
                    "hint_text": "Think about organizational security. Who in your company is responsible for handling security threats? How can your report help protect others?"
                }
            ],
            
            "evidence_items": [
                {
                    "item_id": "email_headers",
                    "name": "Email Headers",
                    "description": "Complete email header information including From, Reply-To, Return-Path, and authentication results",
                    "location": "Email message source",
                    "difficulty": "medium",
                    "points_value": 20,
                    "required": True,
                    "analysis_text": "The header reveals domain mismatches and authentication failures - clear indicators of email spoofing"
                },
                {
                    "item_id": "suspicious_url",
                    "name": "Destination URL",
                    "description": "The actual destination URL hidden behind the 'Verify Account' button",
                    "location": "Button hover tooltip",
                    "difficulty": "easy",
                    "points_value": 15,
                    "required": True,
                    "analysis_text": "URL uses HTTP, points to an unrelated domain, and contains suspicious parameters"
                },
                {
                    "item_id": "company_policy",
                    "name": "Company Security Policy",
                    "description": "Documentation of official IT communication procedures and reporting guidelines",
                    "location": "Company intranet",
                    "difficulty": "easy",
                    "points_value": 10,
                    "required": False,
                    "analysis_text": "Policy confirms IT never asks for passwords via email and all communications come from @yourcompany.com"
                }
            ],
            
            "total_chapters": 5,
            
            "interactive_elements": {
                "has_email_viewer": True,
                "has_header_analysis": True,
                "has_url_inspector": True,
                "has_mini_game": False
            }
        },
        
        "scoring": {
            "max_points": 200,
            "passing_score": 120,
            "time_bonus": 20,
            "perfect_score_bonus": 50,
            "hint_penalty": -5
        },
        
        "estimated_duration": 20,
        "tags": ["phishing", "email", "beginner", "headers", "social_engineering", "incident_response"],
        "created_by": "system",
        "environment_type": "cyber_office",
        "is_published": True,
        "version": "1.0.0",
        
        "statistics": {
            "total_attempts": 0,
            "total_completions": 0,
            "average_score": 0.0,
            "average_duration": 0,
            "success_rate": 0.0
        },
        
        "created_at": datetime.now(timezone.utc),
        "updated_at": datetime.now(timezone.utc)
    }

    # Phase 3: top-level chapters for frontend playability (from content.decision_points)
    dp_list = scenario["content"].get("decision_points", [])
    evidence_items_raw = scenario["content"].get("evidence_items", [])
    chapters = []
    for i, dp in enumerate(dp_list):
        opts = []
        for o in dp.get("options", []):
            opts.append({
                "text": o.get("text", ""),
                "correct": o.get("correct", False),
                "explanation": o.get("explanation", ""),
            })
        ch = {
            "title": dp.get("title", ""),
            "narrative": dp.get("description", ""),
            "decision_point": {
                "options": opts,
                "prompt": dp.get("question", "CHOOSE YOUR ACTION"),
                "hint_text": dp.get("hint_text"),
            },
            "evidence_items": [],
        }
        if i == 0 and evidence_items_raw:
            for j, it in enumerate(evidence_items_raw):
                item = dict(it)
                item["id"] = item.get("item_id", item.get("id", f"ev_{j}"))
                ch["evidence_items"].append(item)
        chapters.append(ch)
    scenario["chapters"] = chapters

    result = await db.scenarios.insert_one(scenario)
    print("Successfully created THE phishing email investigation scenario!")
    print(f"  Scenario ID: {result.inserted_id}")
    print(f"  Title: {scenario['title']}")
    print(f"  Difficulty: {scenario['difficulty']}")
    print(f"  Decision Points: {len(scenario['content']['decision_points'])}")
    print(f"  Chapters (playable): {len(scenario['chapters'])}")
    print(f"  Max Points: {scenario['scoring']['max_points']}")
    print(f"  Estimated Duration: {scenario['estimated_duration']} minutes")

async def main():
    await seed_single_scenario()

if __name__ == "__main__":
    asyncio.run(main())
