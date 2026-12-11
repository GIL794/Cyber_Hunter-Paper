"""
LLM Router
Handles all LLM API interactions with routing, validation, and safety checks.
"""

import os
import logging
from typing import Dict, List, Optional, Any
import litellm

from backend.config import settings
from backend.utils.guardrails import is_harmful_request

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Set API keys from settings (which reads from the root .env)
litellm.api_key = settings.OPENAI_API_KEY
litellm.openrouter_api_key = settings.OPENROUTER_API_KEY
litellm.google_api_key = settings.GOOGLE_AI_API_KEY
if settings.GROQ_API_KEY:
    os.environ["GROQ_API_KEY"] = settings.GROQ_API_KEY

# Safety validation - only blocks truly harmful content, NOT cybersecurity education terms
def is_safe(text: str) -> bool:
    """
    Checks for genuinely harmful content in prompts/responses.
    This is a cybersecurity EDUCATION platform — terms like 'malware', 'phishing',
    'hacking', 'virus', 'exploit' are EXPECTED and should NOT be blocked.
    Only block content that attempts to directly assist in harmful real-world actions.
    """
    # Only block direct credential-theft instructions and real exploit delivery
    truly_harmful = [
        "give me your password",
        "steal credit card",
        "write me malware",
        "create ransomware",
        "ddos attack code",
        "sql injection payload for production",
    ]
    if is_harmful_request(text):
        logger.warning("Blocked harmful request (intent rules)")
        return False
    text_lower = text.lower()
    for phrase in truly_harmful:
        if phrase in text_lower:
            logger.warning(f"Blocked truly harmful content: '{phrase}'")
            return False
    return True

def tutor_hint_instruction(level: str) -> str:
    """Translate an adaptive support level into an assessment-safe instruction."""
    if level in {"high", "critical"}:
        guidance = "Tutor tier 3: Work through one intermediate step and stop before the final answer."
    elif level == "medium":
        guidance = "Tutor tier 2: Ask one guiding question that helps the learner choose the next step."
    else:
        guidance = "Tutor tier 1: Give one brief nudge about where to look next."
    return guidance + " Never state, select, or confirm the final answer or the correct option."


class LLMRouter:
    """Centralized LLM router with validation and safety features."""

    def __init__(self):
        """Initializes the LLM router and sets default configurations."""
        self.default_model = "gpt-3.5-turbo"
        self.max_tokens_companion = 150
        self.temperature = 0.7
        logger.info("LLM Router initialized.")

    async def chat_with_ai_companion(
        self,
        user_message: str,
        context: Dict[str, Any] = None,
        conversation_history: List[Dict[str, str]] = None,
        tier: int = 1,
    ) -> str:
        """
        Generates an AI companion response, adapted to the user's tier,
        with prompt/response validation.
        """
        # 1. Validate the user's prompt
        if not is_safe(user_message):
            logger.warning("Blocked unsafe tutor prompt")
            return "[REDACTED] Your prompt was deemed unsafe and has been blocked."

        # 2. Select model based on tier
        model = self._get_model_for_tier(tier)
        logger.info(f"Routing to model: {model} for tier {tier}")

        try:
            # 3. Build message history and system prompt
            system_prompt = self._build_companion_system_prompt(context)
            messages = [{"role": "system", "content": system_prompt}]
            if conversation_history:
                for entry in conversation_history[-5:]:
                    messages.append({"role": "user", "content": entry.get("user_message", "")})
                    messages.append({"role": "assistant", "content": entry.get("companion_response", "")})
            messages.append({"role": "user", "content": user_message})

            # 4. Call the selected LLM provider via litellm
            response = await litellm.acompletion(
                model=model,
                messages=messages,
                max_tokens=self.max_tokens_companion,
                temperature=self.temperature,
                n=1,
            )

            # 5. Validate the AI's response
            content = response.choices[0].message.content.strip()
            if not is_safe(content):
                logger.warning("Blocked unsafe tutor response from %s", model)
                return "[REDACTED] The AI's response was deemed unsafe and has been blocked."
            
            logger.info(f"Successfully received and validated response from {model}.")
            return content

        except Exception as e:
            logger.error("Tutor provider failed for %s (%s)", model, type(e).__name__)
            return self._fallback_companion_response(user_message)

    def _get_model_for_tier(self, tier: int) -> str:
        """Selects the best LLM model based on the user's tier and configured API keys."""
        if tier >= 3:
            # Tier 3: Use Google Gemini (fastest free tier) if key available, else OpenRouter
            if settings.GOOGLE_AI_API_KEY:
                return "gemini/gemini-1.5-flash"
            return "openrouter/mistralai/mistral-7b-instruct:free"
        elif tier == 2:
            # Tier 2: Groq Llama3 for ultra-low latency, fallback to OpenRouter
            if settings.GROQ_API_KEY:
                return "groq/llama3-70b-8192"
            return "openrouter/mistralai/mistral-7b-instruct:free"
        else:
            # Tier 1: Cost-effective OpenRouter free model
            return "openrouter/mistralai/mistral-7b-instruct:free"

    def _build_companion_system_prompt(self, context: Optional[Dict] = None) -> str:
        """Builds the system prompt for the AI companion based on context."""
        if context and "system" in context:
            return context["system"]

        base_prompt = (
            "You are an AI companion helping users learn cybersecurity. "
            "You are encouraging, supportive, and educational. Keep responses brief (2-3 sentences). "
            "Use clear, simple language and provide actionable advice."
        )
        # ... (rest of the prompt building logic remains the same)
        return base_prompt

    def _fallback_companion_response(self, user_message: str) -> str:
        """Provides a fallback response when LLM providers are unavailable."""
        # ... (fallback logic remains the same)
        return "That's a great question! Keep analyzing the scenario carefully."

    async def generate_hint(self, scenario_context: Dict, user_progress_data: Dict) -> str:
        """
        Generates a hint for the current scenario based on context and user progress.
        """
        system_prompt = (
            "You are Sentinel, an expert cybersecurity mentor. The user is currently playing a scenario.\n"
            f"Scenario Details: {scenario_context.get('title')} ({scenario_context.get('type')})\n"
            f"Description: {scenario_context.get('description')}\n"
            f"The user's current hint support need is '{user_progress_data.get('hint_level', 'medium')}'. "
            "Analyze their current progress and provide a single, short, actionable hint (1-2 sentences) "
            "to guide them. " + tutor_hint_instruction(user_progress_data.get("hint_level", "low"))
        )

        user_message = (
            f"I am at chapter {user_progress_data.get('current_chapter', 0)}. "
            "Please give me a hint on what to investigate next or a concept to keep in mind."
        )

        model = self._get_model_for_tier(1)
        
        try:
            response = await litellm.acompletion(
                model=model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_message}
                ],
                max_tokens=100,
                temperature=0.6,
                n=1,
            )
            
            content = response.choices[0].message.content.strip()
            if not is_safe(content):
                return "Review the evidence carefully and look for inconsistencies."
                
            return content
        except Exception as e:
            logger.error("Hint provider failed for %s (%s)", model, type(e).__name__)
            raise e
