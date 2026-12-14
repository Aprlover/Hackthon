"""
快速诊断 .env 中的视觉模型 (VISION_API_KEY) 与生图模型 (IMAGE_API_KEY) 连通性与延迟。
用法：py scripts/test_api_keys.py
"""
from __future__ import annotations

import base64
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.config import (  # noqa: E402
    IMAGE_API_KEY,
    IMAGE_BASE_URL,
    IMAGE_MODEL,
    VISION_API_KEY,
    VISION_BASE_URL,
    VISION_MODEL,
)
from backend.math_engine import compute_standard_answer  # noqa: E402
from backend.vision_service import _call_image_generation, extract_problems_from_image  # noqa: E402


def main() -> None:
    print("=== 数理棋局 · API 密钥连通性诊断 ===\n")

    # 1. Vision API check
    print(f"[1] 视觉模型: {VISION_MODEL}")
    print(f"    Base URL : {VISION_BASE_URL}")
    if not VISION_API_KEY:
        print("    状态     : 未配置 VISION_API_KEY（请打开 E:\\hackmaster\\.env 填入）\n")
    else:
        print(f"    API Key  : {VISION_API_KEY[:6]}...{VISION_API_KEY[-4:]} (已配置)")
        sample = ROOT / "test_photos" / "questions" / "sample_calc_sheet.png"
        if sample.exists():
            print(f"    正在用示例作业图 ({sample.name}) 实测识图拆题 + SymPy 验算...")
            t0 = time.perf_counter()
            try:
                b64 = base64.b64encode(sample.read_bytes()).decode("ascii")
                res = extract_problems_from_image(b64)
                dt = time.perf_counter() - t0
                print(f"    ✓ 识图成功 ({dt:.2f}s)! 支持题型 {len(res.supportedProblems)} 题, 不支持 {len(res.unsupportedProblems)} 题")
                for p in res.supportedProblems:
                    try:
                        std = compute_standard_answer(p.problemType, p.exprSympy, p.variable, p.lowerBound, p.upperBound)
                        print(f"      ✓ [{p.problemType}] {p.exprSympy}  => SymPy: {std.standardDisplay}")
                    except Exception as exc:
                        print(f"      ✗ [{p.problemType}] {p.exprSympy}  => SymPy 解析失败: {exc}")
                for u in res.unsupportedProblems:
                    print(f"      - [不支持] {u.stem[:45]}")
            except Exception as exc:
                print(f"    ✗ 视觉 API 调用失败: {exc}")
        else:
            print("    提示: 未找到 sample_calc_sheet.png，跳过识图测试。")
        print()

    # 2. Optional Image Gen API check
    print(f"[2] 剧情失败漫画生图模型 (可选): {IMAGE_MODEL}")
    print(f"    Base URL : {IMAGE_BASE_URL}")
    if not IMAGE_API_KEY:
        print("    状态     : 未配置 IMAGE_API_KEY（未配置时自动使用本地剧情分镜漫画，不影响演示）\n")
    else:
        print(f"    API Key  : {IMAGE_API_KEY[:6]}...{IMAGE_API_KEY[-4:]} (已配置)")
        print("    正在发送 1 张测试生图请求...")
        t0 = time.perf_counter()
        try:
            url = _call_image_generation(
                "Crisp anime cel-shaded dark navy and champagne gold chess piece rook glowing cyan, no text"
            )
            dt = time.perf_counter() - t0
            kind = "base64 PNG" if (url or "").startswith("data:image/") else "URL"
            print(f"    ✓ 生图成功 ({dt:.2f}s)! 返回类型: {kind}\n")
        except Exception as exc:
            print(f"    ✗ 生图 API 调用失败: {exc}\n")


if __name__ == "__main__":
    main()
