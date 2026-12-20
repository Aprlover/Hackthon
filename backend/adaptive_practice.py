"""Choose among bounded exercise variants. Never ask the model for a grade."""
from __future__ import annotations

from . import vision_service
from .schemas import StartBattleRequest


def choose(req: StartBattleRequest):
    plan = req.adaptive
    if not plan or len(req.problems) != 3 or not vision_service.VISION_API_KEY:
        return req.problems, None
    if any(a.problemType != b.problemType or a.problemType == "unsupported"
           for a, b in zip(req.problems, plan.alternatives)):
        return req.problems, None
    # No student text, photo, ID or arbitrary expression is sent to the model.
    prompt = (
        f"你是高数助教。练习目标 {plan.focus}，最近首错 {plan.misses} 次，独立答对 {plan.clean} 次。"
        "三个步骤依次为基础、应用、迁移，每步 0 为基础版本，1 为提高版本。"
        "选择每步难度并给一句不含答案的具体学习建议。只返回 JSON，"
        '格式 {"choices":[0,0,1],"coach":"先标出内层函数再求导"}，建议限 60 字。'
    )
    try:
        result = vision_service.generate_classroom_json(prompt, text_budget=3.5)
        choices = result.get("choices")
        coach = result.get("coach")
        if not (isinstance(choices, list) and len(choices) == 3 and
                all(type(i) is int and i in (0, 1) for i in choices) and
                isinstance(coach, str) and 0 < len(coach.strip()) <= 80):
            return req.problems, None
        selected = [plan.alternatives[i] if pick else req.problems[i] for i, pick in enumerate(choices)]
        return selected, coach.strip()
    except (vision_service.ModelUnavailable, ValueError, TypeError, AttributeError, TimeoutError):
        return req.problems, None
