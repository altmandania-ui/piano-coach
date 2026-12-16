"""Settings from the environment, with backend/.env loaded first if it exists (it is gitignored)."""

import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")


def gemini_api_key() -> str | None:
    return os.environ.get("GEMINI_API_KEY") or None


# Tried in order: free-tier models are often "busy" (503), so a busy model hands over to the next one.
FALLBACK_MODELS = ["gemini-3.8-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite"]


def gemini_models() -> list[str]:
    """GEMINI_MODEL from backend/.env first (model names change often), then the fallbacks."""
    preferred = os.environ.get("GEMINI_MODEL")
    return ([preferred] if preferred else []) + [m for m in FALLBACK_MODELS if m != preferred]
