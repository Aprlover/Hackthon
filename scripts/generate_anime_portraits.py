"""
使用 .env 中配置的百炼 qwen-image-3.0（或 OpenAI gpt-image-1）批量生成
高精日系赛璐璐动漫风 4 表情差分立绘（主角无眼镜灰紫微卷发少女 + 傲娇银发黑金王冠反派），
自动裁切为 1:1 高清立绘并写入 frontend/public/assets/ + portraits_manifest.json。

用法：
  1. 在 E:\hackmaster\.env 填入 IMAGE_API_KEY（阿里云百炼 sk-xxx 即可）
  2. 运行: py scripts/generate_anime_portraits.py
"""
from __future__ import annotations

import base64
import io
import json
import sys
from pathlib import Path

import requests
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.config import IMAGE_API_KEY, IMAGE_BASE_URL, IMAGE_MODEL, IMAGE_TIMEOUT_SECONDS  # noqa: E402

ASSETS_DIR = ROOT / "frontend" / "public" / "assets"

HERO_BASE = (
    "Ultra-cute 2D Japanese pastel Q-chibi indie RPG sticker portrait, soft colored dusty-slate/lavender "
    "brush lineart (NO harsh thick black outlines), Pixiv adorable moe chibi illustration, big fluffy round chibi head, "
    "soft plump cheeks, large low-set round glossy glacier-cyan anime eyes with bright circular white highlights, "
    "soft rosy peach cheek blush, minimal omitted nose, light pastel ice-blue cream background (#eef6fb), "
    "bust-up portrait with two cute tiny chibi hands resting gently at the bottom edge, "
    "STRICTLY NO GLASSES, NO text, NO speech bubbles, NO borders, NO watermarks. "
    "Character: cute college anime girl with fluffy shoulder-length silver-white bob hair and vibrant cyan-teal inner dip-dye tips underneath, "
    "signature bouncy curved ahoge hair strand on top, wearing crisp white school shirt, dark slate-navy knit sweater vest and dark teal-slate tie. "
)

RIVAL_BASE = (
    "Ultra-cute 2D Japanese pastel chibi-moe indie RPG visual novel dialogue portrait, soft colored mauve-purple "
    "lineart (no harsh black lines), Pixiv top-tier adorable tsundere anime illustration, soft rounded chibi cheeks, "
    "large glossy ruby-peach anime eyes with bright white highlights, rosy cheek blush, light pastel lilac-dusk background (#eee6fb), "
    "bust-up portrait, NO text, NO speech bubbles, NO borders, NO watermarks. "
    "Character: adorable tsundere dark-pastel anime chess rival with fluffy long pearl-silver hair, "
    "tilted cute mini black-and-gold chess-king crown, dark plum & champagne-gold ruffled mini royal cape with crimson gem bow. "
)

PORTRAIT_SPECS: list[tuple[str, str]] = [
    ("hero_calm.png", HERO_BASE + "Expression: calm, bright, gentle rational smile, warm clear eyes looking at viewer."),
    ("hero_sweat.png", HERO_BASE + "Expression: comically flustered & nervous panic, wide eyes, glossy blue anime sweat drop on temple, cute wavy mouth, soft blush."),
    ("hero_angry.png", HERO_BASE + "Expression: fired-up cute comic angry shout, vivid red anime anger vein mark on bangs, determined brows, mouth open shouting."),
    ("hero_smug.png", HERO_BASE + "Expression: confident triumphant scholar grin, slight playful wink, sparkling golden stars beside cheek, radiant proud eyes."),
    ("rival_smug.png", RIVAL_BASE + "Expression: arrogant haughty smirk, half-lidded confident eyes looking down proudly."),
    ("rival_panic.png", RIVAL_BASE + "Expression: comically shocked & flustered tsundere panic, wide surprised eyes, blue sweat drops, blushing in disbelief."),
    ("rival_angry.png", RIVAL_BASE + "Expression: irritated proud tsundere glare, small red anime anger vein mark on hair, indignant shout."),
    ("rival_defeat.png", RIVAL_BASE + "Expression: defeated embarrassed tsundere pout, blushing cheeks, looking slightly aside with a sweat drop."),
]


def generate_one(prompt: str) -> Image.Image:
    url = f"{IMAGE_BASE_URL}/images/generations"
    headers = {
        "Authorization": f"Bearer {IMAGE_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": IMAGE_MODEL,
        "prompt": prompt,
        "n": 1,
        "size": "1024x1024",
    }
    low = IMAGE_MODEL.lower()
    if "gpt-image" not in low and "qwen-image" not in low:
        payload["response_format"] = "b64_json"

    resp = requests.post(url, headers=headers, json=payload, timeout=IMAGE_TIMEOUT_SECONDS)
    if resp.status_code == 400 and "response_format" in payload:
        payload.pop("response_format", None)
        resp = requests.post(url, headers=headers, json=payload, timeout=IMAGE_TIMEOUT_SECONDS)
    if resp.status_code >= 400:
        raise RuntimeError(f"HTTP {resp.status_code}: {resp.text[:240]}")

    item = (resp.json().get("data") or [{}])[0]
    if item.get("b64_json"):
        raw = base64.b64decode(item["b64_json"])
    elif item.get("url"):
        img_resp = requests.get(item["url"], timeout=30)
        img_resp.raise_for_status()
        raw = img_resp.content
    else:
        raise RuntimeError("响应中未返回图片数据或 URL")

    img = Image.open(io.BytesIO(raw)).convert("RGB")
    return img.resize((512, 512), Image.Resampling.LANCZOS)


def main() -> None:
    if not IMAGE_API_KEY:
        print("[提示] 请先在 E:\\hackmaster\\.env 中填入 IMAGE_API_KEY（阿里云百炼 sk-xxx 即可驱动 qwen-image-3.0）。")
        return

    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    generated: list[str] = []
    print(f"=== 开始生成 8 张高精二次元角色差分立绘 (模型: {IMAGE_MODEL}) ===\n")

    for filename, prompt in PORTRAIT_SPECS:
        print(f"-> 正在生成 {filename} ...")
        try:
            img = generate_one(prompt)
            out_path = ASSETS_DIR / filename
            img.save(out_path, optimize=True)
            generated.append(filename)
            print(f"   ✓ 已保存: {out_path}")
        except Exception as exc:
            print(f"   ✗ 失败: {exc}")

    manifest_path = ASSETS_DIR / "portraits_manifest.json"
    manifest_path.write_text(
        json.dumps(
            {
                "ready": len(generated) == len(PORTRAIT_SPECS),
                "model": IMAGE_MODEL,
                "files": generated,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"\n完成 {len(generated)}/{len(PORTRAIT_SPECS)} 张！请重新运行 npm.cmd run build 即可生效。")


if __name__ == "__main__":
    main()
