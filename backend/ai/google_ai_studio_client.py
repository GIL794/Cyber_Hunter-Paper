"""
Google AI Studio (Gemini) Client
Async wrapper using google-generativeai SDK.
"""
import logging

logger = logging.getLogger(__name__)

try:
    import google.generativeai as genai
    _GENAI_AVAILABLE = True
except ImportError:
    _GENAI_AVAILABLE = False
    logger.warning("google-generativeai not installed. Run: pip install google-generativeai")


class GoogleAIStudioClient:
    """Async-compatible client for Google AI Studio (Gemini models)."""

    DEFAULT_MODEL = "gemini-1.5-flash"

    def __init__(self, api_key: str, model: str = DEFAULT_MODEL):
        if not api_key:
            raise ValueError("Google AI API key is required.")
        self.api_key = api_key
        self.model_name = model
        if _GENAI_AVAILABLE:
            genai.configure(api_key=api_key)
            self._model = genai.GenerativeModel(model)
        else:
            self._model = None

    async def generate_response(
        self,
        system_prompt: str,
        user_prompt: str,
        max_tokens: int = 500,
        temperature: float = 0.7,
    ) -> str:
        """Generate a response using Gemini. Falls back gracefully if SDK unavailable."""
        if not _GENAI_AVAILABLE or self._model is None:
            return "Google AI SDK not installed on the server. Please run: pip install google-generativeai"

        full_prompt = f"{system_prompt}\n\nUser: {user_prompt}\nSentinel:"
        try:
            import asyncio
            # google-generativeai is synchronous; run in executor
            loop = asyncio.get_running_loop()
            response = await loop.run_in_executor(
                None,
                lambda: self._model.generate_content(
                    full_prompt,
                    generation_config=genai.GenerationConfig(
                        max_output_tokens=max_tokens,
                        temperature=temperature,
                    ),
                ),
            )
            return (getattr(response, "text", None) or "").strip() or "No response generated."
        except Exception as exc:  # noqa: BLE001
            logger.error("Google AI Studio error: %s", exc)
            return "I'm having trouble connecting to my knowledge systems. Please try again."

    async def chat_with_ai_companion(
        self,
        user_message: str,
        context: dict | None = None,
        conversation_history: list | None = None,
        tier: int = 1,
    ) -> str:
        system = (context or {}).get("system", "You are Sentinel, a cybersecurity AI mentor.")
        return await self.generate_response(system_prompt=system, user_prompt=user_message)