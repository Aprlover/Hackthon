"""
Day 0 作业照片识别实测脚本（对应 plan-v3.md 第 6 节验收标准）
用法：
  1. 复制 .env.example 为 .env 并填入 VISION_API_KEY
  2. 将 10 张题目图放入 E:\hackmaster\test_photos\questions\
     将 10 张手写答案图放入 E:\hackmaster\test_photos\answers\
  3. 运行: py scripts/benchmark_vision.py
"""
from __future__ import annotations

import base64
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.config import VISION_API_KEY, VISION_MODEL  # noqa: E402
from backend.math_engine import compute_standard_answer  # noqa: E402
from backend.vision_service import extract_problems_from_image, recognize_answer_from_image  # noqa: E402

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}


def encode_img(path: Path) -> str:
    return base64.b64encode(path.read_bytes()).decode("ascii")


def main() -> None:
    if not VISION_API_KEY:
        print("[提示] 尚未配置 VISION_API_KEY。请先复制 .env.example 为 .env 并填入 API Key。")
        return

    q_dir = ROOT / "test_photos" / "questions"
    a_dir = ROOT / "test_photos" / "answers"
    q_dir.mkdir(parents=True, exist_ok=True)
    a_dir.mkdir(parents=True, exist_ok=True)

    q_files = [p for p in sorted(q_dir.iterdir()) if p.suffix.lower() in IMAGE_EXTS]
    a_files = [p for p in sorted(a_dir.iterdir()) if p.suffix.lower() in IMAGE_EXTS]

    print(f"=== 数理棋局 · 识图实测 (模型: {VISION_MODEL}) ===")
    print(f"题目图片: {len(q_files)} 张 | 手写答案图片: {len(a_files)} 张\n")

    if not q_files and not a_files:
        print(f"请将测试图片放入:\n  题目图: {q_dir}\n  答案图: {a_dir}")
        return

    sympy_ok = 0
    total_supported = 0
    for f in q_files:
        t0 = time.perf_counter()
        try:
            res = extract_problems_from_image(encode_img(f))
            dt = time.perf_counter() - t0
            print(f"[题目图] {f.name} ({dt:.2f}s) -> 支持 {len(res.supportedProblems)} 题, 不支持 {len(res.unsupportedProblems)} 题")
            for p in res.supportedProblems:
                total_supported += 1
                try:
                    std = compute_standard_answer(p.problemType, p.exprSympy, p.variable, p.lowerBound, p.upperBound)
                    sympy_ok += 1
                    print(f"   ✓ [{p.problemType}] expr={p.exprSympy} | SymPy={std.standardDisplay} | 难度={std.complexityScore}")
                except Exception as exc:
                    print(f"   ✗ [{p.problemType}] expr={p.exprSympy} SymPy 解析失败: {exc}")
            for u in res.unsupportedProblems:
                print(f"   - [暂不支持] {u.stem[:40]} ({u.unsupportedReason})")
        except Exception as exc:
            print(f"[题目图] {f.name} 失败: {exc}")

    if total_supported > 0:
        rate = sympy_ok / total_supported * 100
        print(f"\n>>> 题目表达式可被 SymPy 直接解析率: {sympy_ok}/{total_supported} ({rate:.1f}%) [目标 >= 80%]\n")

    for f in a_files:
        t0 = time.perf_counter()
        try:
            res = recognize_answer_from_image(encode_img(f), "derivative")
            dt = time.perf_counter() - t0
            print(f"[答案图] {f.name} ({dt:.2f}s) -> 原始='{res.recognizedText}' | SymPy='{res.recognizedSympy}'")
        except Exception as exc:
            print(f"[答案图] {f.name} 失败: {exc}")


if __name__ == "__main__":
    main()
