"""Run untrusted symbolic work in a disposable process for the public demo."""
from __future__ import annotations

import json
import os
import subprocess
import sys
import threading

from .config import MATH_TIMEOUT_SECONDS, PROJECT_ROOT
from .math_engine import (
    classify_combat_outcome,
    compute_standard_answer,
    compute_tangent_calibration,
    diagnose_mistake_offline,
    evaluate_student_tangent,
    grade_student_answer,
)
from .schemas import BattleProblemItem, ExtractedProblemInput

_SLOTS = threading.BoundedSemaphore(2)


class MathUnavailable(RuntimeError):
    pass


def _prepare(problems: list[dict], *, keep_valid_only: bool = False) -> list[dict | None]:
    results = []
    for raw in map(ExtractedProblemInput.model_validate, problems):
        try:
            standard = compute_standard_answer(
                raw.problemType, raw.exprSympy, raw.variable or "x",
                lower_bound=raw.lowerBound, upper_bound=raw.upperBound,
                llm_difficulty=raw.llmDifficultyEstimate,
            )
        except (ValueError, TypeError, ArithmeticError, NotImplementedError):
            if not keep_valid_only:
                raise
            results.append(None)
            continue
        tangent = None
        if raw.problemType == "derivative":
            tangent = compute_tangent_calibration(standard.exprSympy, raw.variable or "x")
        results.append({"standard": standard.model_dump(), "tangent": tangent})
    return results


def _grade(problem: dict, answer: str) -> dict:
    prob = BattleProblemItem.model_validate(problem)
    std = prob.standardAnswer
    correct, normalized, feedback = grade_student_answer(std, answer, prob.variable)
    tangent = None
    if prob.mechanicId == "tangent_calibration" and prob.tangentData is not None:
        tangent = evaluate_student_tangent(prob.tangentData, answer, prob.variable)
    outcome = classify_combat_outcome(std, answer, prob.variable, correct, prob.wrongAttempts, tangent)
    hint = None if correct else diagnose_mistake_offline(std, answer, prob.variable, tangent)
    return {"correct": correct, "normalized": normalized, "feedback": feedback,
            "tangent": tangent, "outcome": outcome, "hint": hint}


_OPERATIONS = {"prepare": _prepare, "grade": _grade}


def run_math(operation: str, **inputs):
    if not MATH_TIMEOUT_SECONDS:
        return _OPERATIONS[operation](**inputs)
    if not _SLOTS.acquire(blocking=False):
        raise MathUnavailable("判题服务繁忙，请稍后重试。")
    try:
        finished = subprocess.run(
            [sys.executable, "-m", "backend.math_worker"],
            cwd=PROJECT_ROOT, input=json.dumps({"operation": operation, "inputs": inputs}),
            env={key: os.environ[key] for key in ("SYSTEMROOT", "WINDIR", "PATH") if key in os.environ},
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, encoding="utf-8",
            timeout=MATH_TIMEOUT_SECONDS, check=True,
        )
        reply = json.loads(finished.stdout)
    except subprocess.TimeoutExpired as exc:
        raise MathUnavailable("计算耗时过长，请简化表达式后重试。") from exc
    except (OSError, subprocess.CalledProcessError, json.JSONDecodeError) as exc:
        raise MathUnavailable("判题服务暂不可用，请稍后重试。") from exc
    finally:
        _SLOTS.release()
    if "error" in reply:
        raise ValueError(reply["error"])
    return reply["result"]


if __name__ == "__main__":
    request = json.load(sys.stdin)
    try:
        result = _OPERATIONS[request["operation"]](**request["inputs"])
        print(json.dumps({"result": result}))
    except (ValueError, TypeError, ArithmeticError, NotImplementedError):
        print(json.dumps({"error": "表达式无法可靠计算，请检查题目和输入，或交由教师核验。"}))
