"""
Concept Mapping & Transfer Learning Tracking
Maps scenarios to cybersecurity concepts and tracks cross-scenario mastery transfer
"""

from statistics import mean
from typing import Dict, List, Any
from bson import ObjectId


CYBERSECURITY_TAXONOMY = {
    "phishing": {
        "related_concepts": ["social_engineering", "email_security"],
        "difficulty_progression": ["phishing_basics", "phishing_recognition", "phishing_defense"],
        "topics": ["email_headers", "url_inspection", "sender_verification"],
        "description": "Email and messaging-based social engineering attacks",
    },
    "social_engineering": {
        "related_concepts": ["phishing", "pretexting", "physical_security"],
        "difficulty_progression": ["se_basics", "se_tactics", "se_defense"],
        "topics": ["psychological_tactics", "trust_exploitation", "manipulation"],
        "description": "Psychological manipulation techniques to breach security",
    },
    "network_security": {
        "related_concepts": ["firewall_rules", "intrusion_detection", "encryption"],
        "difficulty_progression": ["network_basics", "network_attacks", "network_defense"],
        "topics": ["packets", "protocols", "routing", "firewalls"],
        "description": "Network layer attack and defense",
    },
    "encryption": {
        "related_concepts": ["network_security", "cryptography"],
        "difficulty_progression": ["encryption_basics", "encryption_algorithms", "encryption_attacks"],
        "topics": ["symmetric_crypto", "asymmetric_crypto", "hashing"],
        "description": "Cryptographic techniques and key management",
    },
    "password_security": {
        "related_concepts": ["authentication", "identity_management"],
        "difficulty_progression": ["password_basics", "password_attacks", "password_defense"],
        "topics": ["password_strength", "hashing", "salt", "brute_force"],
        "description": "Password creation, storage, and attack mitigation",
    },
    "authentication": {
        "related_concepts": ["password_security", "identity_management", "mfa"],
        "difficulty_progression": ["auth_basics", "auth_mechanisms", "auth_attacks"],
        "topics": ["mfa", "oauth", "jwt", "biometrics"],
        "description": "User authentication and verification mechanisms",
    },
    "malware": {
        "related_concepts": ["endpoint_security", "incident_response"],
        "difficulty_progression": ["malware_basics", "malware_types", "malware_defense"],
        "topics": ["viruses", "trojans", "ransomware", "detection"],
        "description": "Malicious software types and countermeasures",
    },
    "incident_response": {
        "related_concepts": ["malware", "forensics", "compliance"],
        "difficulty_progression": ["ir_basics", "ir_procedures", "ir_advanced"],
        "topics": ["detection", "containment", "eradication", "recovery"],
        "description": "Security incident response and recovery procedures",
    },
}


class ConceptMapper:
    """Map scenarios to concepts and track mastery transfer"""

    @staticmethod
    def get_scenario_concepts(scenario_doc: Dict) -> List[str]:
        """Extract concept tags from scenario document"""
        meta = scenario_doc.get("_meta", {})
        if not isinstance(meta, dict):
            return []

        tags = meta.get("concept_tags", [])
        if not isinstance(tags, list):
            return []

        return [tag.lower().strip() for tag in tags if isinstance(tag, str)]

    @staticmethod
    async def compute_concept_mastery(db, user_id: str, concept: str) -> Dict[str, Any]:
        """
        Compute user's mastery level for a concept (aggregated across all scenarios with that tag).
        
        Returns mastery score (0-1), level, and supporting details.
        """
        concept = concept.lower().strip()

        # Validate concept is in taxonomy
        if concept not in CYBERSECURITY_TAXONOMY:
            return {
                "mastery_level": "unknown_concept",
                "mastery_score": 0.0,
                "attempts": 0,
                "concept": concept,
            }

        try:
            user_id_obj = ObjectId(user_id)
        except Exception:
            return {
                "mastery_level": "invalid_user_id",
                "mastery_score": 0.0,
                "attempts": 0,
            }

        # Find all scenarios tagged with this concept
        scenarios_with_concept = await db.scenarios.find(
            {"_meta.concept_tags": {"$regex": f"^{concept}$", "$options": "i"}}
        ).to_list(100)

        scenario_ids = [s["_id"] for s in scenarios_with_concept]

        if not scenario_ids:
            return {
                "mastery_level": "no_scenarios_found",
                "mastery_score": 0.0,
                "attempts": 0,
                "concept": concept,
            }

        # Get user's performance on those scenarios
        attempts = (
            await db.user_progress.find(
                {"user_id": user_id_obj, "scenario_id": {"$in": scenario_ids}}
            ).to_list(200)
        )

        if not attempts:
            return {
                "mastery_level": "not_attempted",
                "mastery_score": 0.0,
                "attempts": 0,
                "concept": concept,
                "scenario_count": len(scenario_ids),
            }

        # Compute average accuracy across completed attempts
        completed = [a for a in attempts if a.get("status") == "completed"]

        if not completed:
            return {
                "mastery_level": "attempted_not_completed",
                "mastery_score": 0.0,
                "attempts": len(attempts),
                "concept": concept,
            }

        accuracies = [
            float(a.get("performance_metrics", {}).get("accuracy_score", 0.5))
            for a in completed
            if isinstance(a.get("performance_metrics", {}).get("accuracy_score"), (int, float))
        ]

        if not accuracies:
            accuracies = [0.5]  # Default if no explicit accuracy found

        avg_accuracy = mean(accuracies)

        mastery_level = (
            "advanced"
            if avg_accuracy >= 0.80
            else "intermediate"
            if avg_accuracy >= 0.60
            else "beginner"
        )

        return {
            "mastery_level": mastery_level,
            "mastery_score": round(avg_accuracy, 3),
            "attempts": len(completed),
            "concept": concept,
            "scenarios_completed": len(completed),
            "total_scenarios_available": len(scenario_ids),
        }

    @staticmethod
    async def compute_transfer_signal(
        db, user_id: str, source_concept: str, target_concept: str
    ) -> Dict[str, Any]:
        """
        Measure if mastering source_concept predicts improvement on target_concept.
        
        Detects concept transfer learning: user applies knowledge from one domain to another.
        """
        source_mastery = await ConceptMapper.compute_concept_mastery(db, user_id, source_concept)
        target_mastery = await ConceptMapper.compute_concept_mastery(db, user_id, target_concept)

        # Transfer signal: if source is mastered (>=0.75) and target shows competence (>=0.60)
        if (
            source_mastery.get("mastery_score", 0.0) >= 0.75
            and target_mastery.get("mastery_score", 0.0) >= 0.60
        ):
            transfer_detected = True
            # Transfer strength: how much better is target vs baseline ~0.5
            transfer_strength = target_mastery.get("mastery_score", 0.5) - 0.5
        else:
            transfer_detected = False
            transfer_strength = 0.0

        return {
            "source_concept": source_concept,
            "target_concept": target_concept,
            "transfer_detected": transfer_detected,
            "transfer_strength": round(transfer_strength, 3),
            "source_mastery": source_mastery.get("mastery_score", 0.0),
            "target_mastery": target_mastery.get("mastery_score", 0.0),
            "source_level": source_mastery.get("mastery_level"),
            "target_level": target_mastery.get("mastery_level"),
        }

    @staticmethod
    async def compute_all_transfer_signals(db, user_id: str) -> Dict[str, Any]:
        """
        Compute transfer signals for all related concept pairs.
        
        Shows which knowledge domains user has successfully transferred between.
        """
        transfers_detected = []

        for source, taxonomy_info in CYBERSECURITY_TAXONOMY.items():
            related = taxonomy_info.get("related_concepts", [])

            for target in related:
                if source != target:
                    transfer = await ConceptMapper.compute_transfer_signal(
                        db, user_id, source, target
                    )

                    if transfer.get("transfer_detected"):
                        transfers_detected.append(transfer)

        return {
            "user_id": user_id,
            "transfers_detected": transfers_detected,
            "transfer_count": len(transfers_detected),
            "strongest_transfer": (
                max(transfers_detected, key=lambda x: x["transfer_strength"])
                if transfers_detected
                else None
            ),
        }

    @staticmethod
    async def get_scenario_recommendations_with_transfer(db, user_id: str) -> List[Dict]:
        """
        Recommend scenarios that enable concept transfer learning.
        
        Prioritize scenarios that test concepts related to user's mastered domains.
        """
        try:
            user_id_obj = ObjectId(user_id)
        except Exception:
            return []

        # Find scenarios user has NOT yet attempted
        attempted_scenario_ids = await db.user_progress.distinct(
            "scenario_id", {"user_id": user_id_obj}
        )

        candidates = await db.scenarios.find(
            {"_id": {"$nin": attempted_scenario_ids}}
        ).to_list(100)

        if not candidates:
            return []

        scored_candidates = []

        for candidate in candidates:
            candidate_concepts = ConceptMapper.get_scenario_concepts(candidate)

            # Score by transfer opportunity
            transfer_score = 0.0

            for target_concept in candidate_concepts:
                # Find concepts user has mastered
                for mastered_concept in CYBERSECURITY_TAXONOMY.keys():
                    mastery = await ConceptMapper.compute_concept_mastery(
                        db, user_id, mastered_concept
                    )

                    if mastery.get("mastery_score", 0.0) >= 0.75:
                        # Check if mastered concept helps new concept (related)
                        target_taxonomy = CYBERSECURITY_TAXONOMY.get(target_concept, {})
                        if mastered_concept in target_taxonomy.get("related_concepts", []):
                            transfer_score += 0.3

            scored_candidates.append(
                {
                    "scenario_id": str(candidate["_id"]),
                    "scenario_title": candidate.get("title", "Unknown"),
                    "concepts": candidate_concepts,
                    "transfer_opportunity_score": round(transfer_score, 3),
                    "reason": "concept_transfer_learning" if transfer_score > 0 else "new_concept",
                }
            )

        # Sort by transfer opportunity score (highest first)
        return sorted(
            scored_candidates, key=lambda x: x["transfer_opportunity_score"], reverse=True
        )
