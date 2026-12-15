"""Capture model results, then score them against an independently reviewed rubric."""
from __future__ import annotations

import argparse
import base64
import json
import mimetypes
from pathlib import Path
import sys
import time
from typing import get_args

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.config import VISION_API_KEY, VISION_MODEL  # noqa: E402
from backend.schemas import ProblemType  # noqa: E402
from backend.vision_service import extract_problems_from_image, recognize_answer_from_image  # noqa: E402

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp"}


def read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def load_samples(dataset: Path) -> list[dict]:
    manifest = read_json(dataset / "manifest.json")
    samples = []
    seen = set()
    for category in ("questions", "answers"):
        entries = manifest.get(category, [])
        if not isinstance(entries, list) or len(entries) != 10:
            raise ValueError(f"{category} 需要恰好 10 张真实照片。")
        for entry in entries:
            filename = entry["file"]
            if not isinstance(filename, str) or "/" in filename or "\\" in filename:
                raise ValueError("file 只能填样本文件名。")
            image = dataset / category / filename
            sample_id = f"{category}/{filename}"
            if image.suffix.lower() not in IMAGE_EXTS or not image.is_file() or sample_id in seen:
                raise ValueError(f"样本不存在、格式不支持或重复：{sample_id}")
            seen.add(sample_id)
            expected = entry.get("expectedCount") if category == "questions" else 1
            if type(expected) is not int or expected < 1:
                raise ValueError(f"题图必须标注正确的题目数量：{sample_id}")
            if category == "answers" and entry.get("problemType") not in get_args(ProblemType):
                raise ValueError(f"答案图必须标注真实题型：{sample_id}")
            samples.append({"id": sample_id, "image": image, "category": category, "expected": expected,
                            "problemType": entry.get("problemType")})
    return samples


def capture(dataset: Path, output: Path) -> None:
    samples = load_samples(dataset)
    if not VISION_API_KEY:
        raise ValueError("未配置 VISION_API_KEY，不能执行真实识图基准。")
    results = []
    for sample in samples:
        row = {key: value for key, value in sample.items() if key != "image"}
        started = time.perf_counter()
        try:
            image = sample["image"]
            media = mimetypes.guess_type(image)[0]
            encoded = base64.b64encode(image.read_bytes()).decode("ascii")
            data = f"data:{media};base64,{encoded}"
            if sample["category"] == "questions":
                response = extract_problems_from_image(data)
                row["recognized"] = [
                    item.model_dump() for item in response.supportedProblems + response.unsupportedProblems
                ]
            else:
                row["recognized"] = [recognize_answer_from_image(data, sample["problemType"]).model_dump()]
        except Exception as exc:
            row["error"] = type(exc).__name__
            row["recognized"] = []
        row["seconds"] = round(time.perf_counter() - started, 2)
        results.append(row)
        print(f"{row['id']}: {len(row['recognized'])}/{row['expected']} 条识别结果，{row['seconds']}s")
    with output.open("x", encoding="utf-8") as file:
        json.dump({"model": VISION_MODEL, "samples": results}, file, ensure_ascii=False, indent=2)


def score(report: Path, review: Path) -> bool:
    samples = read_json(report)["samples"]
    counts = read_json(review)
    if len(samples) != 20 or sum(row["category"] == "questions" for row in samples) != 10:
        raise ValueError("报告必须包含 10 张题图和 10 张答案图。")
    if set(counts) != {row["id"] for row in samples}:
        raise ValueError("人工复核须覆盖报告中的每个样本。失败的样本请填 0。")
    totals = {"questions": [0, 0], "answers": [0, 0]}
    for row in samples:
        accepted = counts[row["id"]]
        if type(accepted) is not int or not 0 <= accepted <= min(row["expected"], len(row["recognized"])):
            raise ValueError(f"复核计数超出范围：{row['id']}")
        if row["category"] == "answers" and accepted and not row["recognized"][0].get("recognizedSympy"):
            raise ValueError(f"无可用公式的样本不能判通过：{row['id']}")
        total = totals[row["category"]]
        total[0] += accepted
        total[1] += row["expected"]
    passed = True
    for category, (threshold, label) in {
        "questions": (80, "印刷题完全识别正确"), "answers": (60, "手写答案改一处内可用"),
    }.items():
        accepted, expected = totals[category]
        pct = accepted / expected * 100
        passed &= accepted * 100 >= expected * threshold
        print(f"{label} {accepted}/{expected}（{pct:.1f}%，验收门槛 {threshold}%）")
    return passed


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    collect = commands.add_parser("capture", help="调用模型，保存 20 张照片的识别结果")
    collect.add_argument("--dataset", type=Path, default=ROOT / "test_photos")
    collect.add_argument("--output", type=Path, required=True)
    review = commands.add_parser("score", help="按人工复核结果计算指标")
    review.add_argument("--report", type=Path, required=True)
    review.add_argument("--review", type=Path, required=True)
    args = parser.parse_args()
    try:
        if args.command == "capture":
            capture(args.dataset, args.output)
            return 0
        return 0 if score(args.report, args.review) else 2
    except (OSError, ValueError, TypeError, KeyError) as exc:
        print(f"识图验收无法完成：{exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
