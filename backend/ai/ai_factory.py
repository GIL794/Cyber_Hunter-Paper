"""
AI Client Factory
Returns the appropriate AI client based on configuration.
"""
from backend.llm_router import LLMRouter

def get_ai_client(provider: str):
    """
    Returns an instance of the LLMRouter.
    The 'provider' argument is kept for compatibility but is no longer used
    as the router handles provider selection internally.
    """
    return LLMRouter()