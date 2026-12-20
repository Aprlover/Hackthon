from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parent.parent
CONTENT_DIR = PROJECT_ROOT / "content"

load_dotenv(PROJECT_ROOT / ".env")
DB_PATH = Path(os.getenv("GAMBIT_DB_PATH", str(PROJECT_ROOT / "backend" / "calculus_gambit.db")))
PUBLIC_DEMO = os.getenv("GAMBIT_PUBLIC_DEMO") == "1"
SESSION_SECRET = os.getenv("GAMBIT_SESSION_SECRET", "")
TEACHER_KEY = os.getenv("GAMBIT_TEACHER_KEY", "")
VIDEO_UPLOAD_DIR = Path(os.getenv("GAMBIT_VIDEO_DIR", str(DB_PATH.parent / "uploads" / "videos")))
VIDEO_UPLOAD_LIMIT = 25 * 1024 * 1024
VIDEO_REQUEST_LIMIT = VIDEO_UPLOAD_LIMIT + 128 * 1024
MATH_TIMEOUT_SECONDS = int(os.getenv("GAMBIT_MATH_TIMEOUT_SECONDS", "12" if PUBLIC_DEMO else "0"))

VISION_BASE_URL = os.getenv("VISION_BASE_URL", "https://dashscope.aliyuncs.com/compatible-mode/v1").rstrip("/")
VISION_MODEL = os.getenv("VISION_MODEL", "qwen-vl-max")
VISION_ANSWER_MODEL = os.getenv("VISION_ANSWER_MODEL", "").strip()
VISION_FALLBACK_MODEL = os.getenv("VISION_FALLBACK_MODEL", "Qwen3.8-max").strip()
VISION_API_KEY = os.getenv("VISION_API_KEY", "").strip()
LLM_TIMEOUT_SECONDS = int(os.getenv("LLM_TIMEOUT_SECONDS", "60"))

# Story-aware Failure Comic Image Generation (OpenAI gpt-image-1 / compatible endpoint)
IMAGE_BASE_URL = os.getenv("IMAGE_BASE_URL", "https://api.openai.com/v1").rstrip("/")
IMAGE_MODEL = os.getenv("IMAGE_MODEL", "gpt-image-1")
IMAGE_API_KEY = os.getenv("IMAGE_API_KEY", "").strip()
IMAGE_TIMEOUT_SECONDS = int(os.getenv("IMAGE_TIMEOUT_SECONDS", "45"))
