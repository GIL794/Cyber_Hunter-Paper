"""
xAPI (Experience API) Tracking Service
Implements xAPI statements for tracking learner interactions and performance
Used by the adaptive learning engine for real-time difficulty adjustment
"""

from typing import Dict, Any, Optional, List
from datetime import datetime, timezone
from pydantic import BaseModel, Field
from enum import Enum

class XAPIVerbType(str, Enum):
    """Standard xAPI verbs for learning activities"""
    ATTEMPTED = "attempted"
    COMPLETED = "completed"
    ANSWERED = "answered"
    PASSED = "passed"
    FAILED = "failed"
    EXPERIENCED = "experienced"
    INTERACTED = "interacted"
    REQUESTED_HINT = "requested-hint"
    SKIPPED = "skipped"
    MASTERED = "mastered"

class BloomLevel(str, Enum):
    """Bloom's Taxonomy cognitive levels"""
    REMEMBER = "remember"
    UNDERSTAND = "understand"
    APPLY = "apply"
    ANALYZE = "analyze"
    EVALUATE = "evaluate"
    CREATE = "create"

class XAPIActor(BaseModel):
    """Represents the learner in xAPI statement"""
    object_type: str = Field(default="Agent", alias="objectType")
    account: Dict[str, str]
    name: Optional[str] = None

class XAPIVerb(BaseModel):
    """Represents the action in xAPI statement"""
    id: str
    display: Dict[str, str]

class XAPIObject(BaseModel):
    """Represents the learning object in xAPI statement"""
    id: str
    object_type: str = Field(default="Activity", alias="objectType")
    definition: Optional[Dict[str, Any]] = None

class XAPIResult(BaseModel):
    """Represents the outcome of the learning activity"""
    success: Optional[bool] = None
    completion: Optional[bool] = None
    response: Optional[str] = None
    duration: Optional[str] = None  # ISO 8601 duration format
    score: Optional[Dict[str, float]] = None
    extensions: Optional[Dict[str, Any]] = None

class XAPIContext(BaseModel):
    """Provides context for the learning activity"""
    registration: Optional[str] = None
    context_activities: Optional[Dict[str, List[Dict]]] = Field(None, alias="contextActivities")
    extensions: Optional[Dict[str, Any]] = None

class XAPIStatement(BaseModel):
    """Complete xAPI statement structure"""
    id: Optional[str] = None
    actor: XAPIActor
    verb: XAPIVerb
    object: XAPIObject
    result: Optional[XAPIResult] = None
    context: Optional[XAPIContext] = None
    timestamp: Optional[datetime] = None
    stored: Optional[datetime] = None
    authority: Optional[XAPIActor] = None
    version: str = "1.0.3"

    model_config = {"populate_by_name": True}

class XAPITracker:
    """Service for creating and managing xAPI statements"""
    
    def __init__(self, database):
        self.db = database
        self.base_url = "https://cyber-hunter.edu"
    
    async def create_statement(
        self,
        user_id: str,
        user_name: str,
        verb: str,
        activity_id: str,
        activity_name: str,
        activity_description: Optional[str] = None,
        result: Optional[Dict[str, Any]] = None,
        context: Optional[Dict[str, Any]] = None
    ) -> XAPIStatement:
        """Create a complete xAPI statement"""
        
        # Create actor
        actor = XAPIActor(
            account={
                "homePage": self.base_url,
                "name": user_id
            },
            name=user_name
        )
        
        # Create verb
        verb_obj = XAPIVerb(
            id=f"{self.base_url}/verbs/{verb}",
            display={"en-US": verb}
        )
        
        # Create object
        obj = XAPIObject(
            id=f"{self.base_url}/activities/{activity_id}",
            definition={
                "name": {"en-US": activity_name},
                "description": {"en-US": activity_description or activity_name},
                "type": f"{self.base_url}/activity-types/scenario-element"
            }
        )
        
        # Create result if provided
        result_obj = None
        if result:
            result_obj = XAPIResult(**result)
        
        # Create context if provided
        context_obj = None
        if context:
            context_obj = XAPIContext(**context)
        
        # Create statement
        statement = XAPIStatement(
            actor=actor,
            verb=verb_obj,
            object=obj,
            result=result_obj,
            context=context_obj,
            timestamp=datetime.now(timezone.utc)
        )
        
        # Store in database
        await self.store_statement(statement)
        
        return statement
    
    async def store_statement(self, statement: XAPIStatement):
        """Store xAPI statement in database"""
        statement_dict = statement.model_dump(by_alias=True, exclude_none=True)
        statement_dict['stored'] = datetime.now(timezone.utc)
        await self.db.xapi_statements.insert_one(statement_dict)
    
    def _infer_bloom_level(self, chapter: int) -> str:
        """Infer Bloom's taxonomy level based on chapter"""
        bloom_mapping = {
            0: BloomLevel.REMEMBER.value,      # Initial assessment
            1: BloomLevel.UNDERSTAND.value,    # Email header analysis
            2: BloomLevel.APPLY.value,         # URL analysis
            3: BloomLevel.ANALYZE.value,       # Social engineering tactics
            4: BloomLevel.EVALUATE.value,      # Appropriate response
            5: BloomLevel.CREATE.value        # Solution creation
        }
        return bloom_mapping.get(chapter, BloomLevel.APPLY.value)
    
    async def get_bloom_mastery(self, user_id: str) -> Dict[str, float]:
        """Calculate mastery level for each Bloom's taxonomy level"""
        
        statements = await self.db.xapi_statements.find({
            "actor.account.name": user_id,
            "verb.display.en-US": "answered"
        }).to_list(length=None)
        
        bloom_performance = {level.value: [] for level in BloomLevel}
        
        for statement in statements:
            extensions = statement.get('result', {}).get('extensions', {})
            bloom_level = extensions.get(f"{self.base_url}/extensions/bloom-level")
            
            if bloom_level and 'score' in statement.get('result', {}):
                score = statement['result']['score'].get('scaled', 0)
                bloom_performance[bloom_level].append(score)
        
        # Calculate mastery (average score per level)
        mastery = {}
        for level, scores in bloom_performance.items():
            mastery[level] = sum(scores) / len(scores) if scores else 0
        
        return mastery


class SessionEngagementAnalyzer:
    """Compute engagement momentum and phase shifts within a session."""

    @staticmethod
    def _parse_timestamp(value: Any) -> Optional[datetime]:
        if isinstance(value, datetime):
            return value
        if isinstance(value, str):
            try:
                return datetime.fromisoformat(value.replace("Z", "+00:00"))
            except ValueError:
                return None
        return None

    @staticmethod
    def _compute_inter_statement_delays(statements: List[Dict[str, Any]]) -> List[float]:
        """Return delays in seconds between consecutive statements."""
        if len(statements) < 2:
            return []

        delays: List[float] = []
        ordered = sorted(
            statements,
            key=lambda s: SessionEngagementAnalyzer._parse_timestamp(s.get("timestamp")) or datetime.min,
        )

        previous_ts: Optional[datetime] = None
        for statement in ordered:
            current_ts = SessionEngagementAnalyzer._parse_timestamp(statement.get("timestamp"))
            if not current_ts:
                continue
            if previous_ts is not None:
                delay = max(0.0, (current_ts - previous_ts).total_seconds())
                delays.append(delay)
            previous_ts = current_ts
        return delays

    @staticmethod
    def _detect_engagement_phase(delays: List[float], accuracies: List[float]) -> Dict[str, Any]:
        """Classify phase as warm_up, optimal_flow, or fatigue with confidence."""
        if not accuracies:
            return {
                "phase": "warm_up",
                "confidence": 0.2,
                "reason": "insufficient_accuracy_data",
            }

        mean_accuracy = sum(accuracies) / len(accuracies)
        mean_delay = (sum(delays) / len(delays)) if delays else 0.0

        if mean_accuracy >= 0.75 and mean_delay <= 45:
            return {"phase": "optimal_flow", "confidence": 0.85, "reason": "high_accuracy_low_latency"}
        if mean_accuracy < 0.55 and mean_delay >= 75:
            return {"phase": "fatigue", "confidence": 0.8, "reason": "low_accuracy_high_latency"}
        return {"phase": "warm_up", "confidence": 0.6, "reason": "transition_state"}

    @staticmethod
    async def compute_session_engagement_score(db, user_id: str, session_id: str) -> Dict[str, Any]:
        """Compute holistic session engagement score and phase signal."""
        statements = (
            await db.xapi_statements.find(
                {
                    "actor.account.name": str(user_id),
                    "context.registration": str(session_id),
                }
            )
            .sort("timestamp", 1)
            .to_list(length=200)
        )

        if not statements:
            return {
                "session_id": str(session_id),
                "engagement_score": 0.0,
                "phase_analysis": {"phase": "warm_up", "confidence": 0.2, "reason": "no_statements"},
                "statement_count": 0,
            }

        delays = SessionEngagementAnalyzer._compute_inter_statement_delays(statements)

        accuracies: List[float] = []
        for statement in statements:
            success = statement.get("result", {}).get("success")
            if success is not None:
                accuracies.append(1.0 if bool(success) else 0.0)

        phase_analysis = SessionEngagementAnalyzer._detect_engagement_phase(delays, accuracies)

        mean_accuracy = (sum(accuracies) / len(accuracies)) if accuracies else 0.5
        mean_delay = (sum(delays) / len(delays)) if delays else 0.0
        latency_component = max(0.0, min(1.0, 1.0 - (mean_delay / 180.0)))

        engagement_score = max(
            0.0,
            min(
                1.0,
                0.65 * mean_accuracy + 0.35 * latency_component,
            ),
        )

        return {
            "session_id": str(session_id),
            "engagement_score": round(engagement_score, 3),
            "phase_analysis": phase_analysis,
            "mean_accuracy": round(mean_accuracy, 3),
            "mean_delay_seconds": round(mean_delay, 2),
            "statement_count": len(statements),
        }