from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parent.parent
CONTENT_DIR = PROJECT_ROOT / "content"
DB_PATH = PROJECT_ROOT / "backend" / "calculus_gambit.db"

load_dotenv(PROJECT_ROOT / ".env")

VISION_BASE_URL = os.getenv("VISION_BASE_URL", "https://dashscope.aliyuncs.com/compatible-mode/v1").rstrip("/")
VISION_MODEL = os.getenv("VISION_MODEL", "qwen-vl-max")
VISION_FALLBACK_MODEL = os.getenv("VISION_FALLBACK_MODEL", "Qwen3.8-max").strip()
VISION_API_KEY = os.getenv("VISION_API_KEY", "").strip()
LLM_TIMEOUT_SECONDS = int(os.getenv("LLM_TIMEOUT_SECONDS", "60"))

# Story-aware Failure Comic Image Generation (OpenAI gpt-image-1 / compatible endpoint)
IMAGE_BASE_URL = os.getenv("IMAGE_BASE_URL", "https://api.openai.com/v1").rstrip("/")
IMAGE_MODEL = os.getenv("IMAGE_MODEL", "gpt-image-1")
IMAGE_API_KEY = os.getenv("IMAGE_API_KEY", "").strip()
IMAGE_TIMEOUT_SECONDS = int(os.getenv("IMAGE_TIMEOUT_SECONDS", "45"))
