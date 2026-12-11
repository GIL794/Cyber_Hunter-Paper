"""
OpenRouter AI Client
Async wrapper around the OpenRouter API using httpx for non-blocking requests.
"""
import httpx
import logging

logger = logging.getLogger(__name__)


class OpenRouterClient:
    """Async client for the OpenRouter LLM API."""

    BASE_URL = "https://openrouter.ai/api/v1"
    DEFAULT_MODEL = "mistralai/mistral-7b-instruct:free"

    def __init__(self, api_key: str, model: str = DEFAULT_MODEL):
        if not api_key:
            raise ValueError("OpenRouter API key is required.")
        self.api_key = api_key
        self.model = model

    async def generate_response(
        self,
        system_prompt: str,
        user_prompt: str,
        model: str | None = None,
        max_tokens: int = 500,
        temperature: float = 0.7,
    ) -> str:
        """
        Asynchronously generates a response from the OpenRouter API.
        Returns the text content or a fallback string on error.
        """
        chosen_model = model or self.model
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
            "HTTP-Referer": "https://cyber-hunter-app.example.com",
            "X-Title": "Cyber Hunter",
        }
        payload = {
            "model": chosen_model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "max_tokens": max_tokens,
            "temperature": temperature,
        }

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(
                    f"{self.BASE_URL}/chat/completions",
                    headers=headers,
                    json=payload,
                )
                response.raise_for_status()
                data = response.json()
                choices = data.get("choices", [])
                if choices:
                    return choices[0]["message"]["content"].strip()
                logger.warning("OpenRouter returned no choices: %s", data)
                return "I'm having trouble processing that right now. Please try again."

        except httpx.HTTPStatusError as exc:
            logger.error("OpenRouter HTTP error %s: %s", exc.response.status_code, exc.response.text)
            return "Connectivity issue. Try again in a moment."
        except httpx.RequestError as exc:
            logger.error("OpenRouter request error: %s", exc)
            return "Network error. Please check your connection."
        except Exception as exc:  # noqa: BLE001
            logger.error("Unexpected OpenRouter error: %s", exc)
            return "An unexpected error occurred."

    # Convenience alias used by LLMRouter
    async def chat_with_ai_companion(
        self,
        user_message: str,
        context: dict | None = None,
        conversation_history: list | None = None,
        tier: int = 1,
    ) -> str:
        system = (context or {}).get("system", "You are Sentinel, a cybersecurity AI mentor.")
        return await self.generate_response(
            system_prompt=system,
            user_prompt=user_message,
        )