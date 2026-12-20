from __future__ import annotations

import json
import random
import threading
import uuid
from collections import OrderedDict
from contextlib import asynccontextmanager
from contextvars import copy_context
from typing import Any

from fastapi import BackgroundTasks, FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import adaptive_practice, assignments, classroom, learning_ai, teaching_media, teahouse
from .config import (
    CONTENT_DIR, IMAGE_API_KEY, IMAGE_MODEL, PROJECT_ROOT, PUBLIC_DEMO,
    SESSION_SECRET, VISION_API_KEY, VISION_MODEL,
)
from .database import (
    add_wrong_notebook_entry,
    clear_red_mark,
    record_review,
    get_profile,
    init_db,
    list_wrong_notebook,
    load_battle,
    record_battle_completed,
    record_problem_solved,
    save_battle,
    save_story,
    select_theme,
)
from .math_worker import MathUnavailable, run_math
from .public_demo import APP_ORIGINS, PublicDemoMiddleware
from .schemas import (
    AdjustDifficultyRequest,
    BLACK_PIECE_META,
    BattleMode,
    BattleProblemItem,
    BattleStateResponse,
    ComputedStandardAnswer,
    DIFFICULTY_TIME_SECONDS,
    EndingType,
    ExtractImageRequest,
    ExtractImageResponse,
    ExtractedProblemInput,
    FailureComicPack,
    FailureComicPrepareRequest,
    GoalAdventureRequest,
    ProblemType,
    ProfileSummaryResponse,
    RecognizeAnswerRequest,
    RecognizeAnswerResponse,
    RevealAnswerRequest,
    SelectThemeRequest,
    SolveMathImageRequest,
    SolveMathImageResponse,
    StartBattleRequest,
    StoryGenerateRequest,
    StoryPack,
    SubmitAnswerRequest,
    SubmitAnswerResponse,
    TimeoutEventRequest,
    TimeoutEventResponse,
    WORLD_BIBLE,
)
from .vision_service import (
    AREA_BY_TYPE,
    build_fallback_story,
    build_verified_explanation,
    extract_problems_from_image,
    generate_failure_comic_pack,
    generate_mistake_diagnosis,
    generate_story_pack,
    recognize_answer_from_image,
    solve_math_from_image,
)

# In-memory cache for pre-generated story-aware failure comics (keyed by battleId)
_COMIC_CACHE: OrderedDict[str, FailureComicPack] = OrderedDict()
_COMIC_LOCK = threading.Lock()


def _cache_comic(battle_id: str, pack: FailureComicPack) -> None:
    # Caller holds _COMIC_LOCK. Keep the number of generated image packs bounded.
    _COMIC_CACHE[battle_id] = pack
    _COMIC_CACHE.move_to_end(battle_id)
    if len(_COMIC_CACHE) > 24:
        _COMIC_CACHE.popitem(last=False)


def _run_comic_generation_job(battle_id: str, missed_topics: list[str]) -> None:
    battle, _ = load_battle(battle_id)
    if not battle:
        return
    topics = missed_topics or list(dict.fromkeys(p.pieceName for p in battle.problems if p.redMark))
    pack = generate_failure_comic_pack(battle, topics)
    with _COMIC_LOCK:
        _cache_comic(battle_id, pack)

MOVE_VARIANTS = ["arc_slam", "dash_stop"]
COUNTER_VARIANTS = ["crimson_pulse", "ground_crack"]
TIMEOUT_VARIANTS = ["heavy_slam", "ranged_bolt"]

GOAL_KEYWORD_MAP: list[tuple[ProblemType, tuple[str, ...]]] = [
    ("derivative", ("求导", "导数", "链式", "复合", "切线", "变化率")),
    ("higher_derivative", ("高阶", "二阶导", "三阶导", "多次求导")),
    ("extrema", ("极值", "单调", "驻点", "最大", "最小")),
    ("inflection", ("凹凸", "拐点", "曲率")),
    ("definite_integral", ("定积分", "面积", "牛顿", "莱布尼茨")),
    ("indefinite_integral", ("不定积分", "原函数", "凑微分", "换元", "分部")),
    ("limit", ("极限", "无穷", "洛必达", "等价无穷小", "泰勒")),
]
FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"


def _pick_non_repeating(pool: list[str], last_used: str | None) -> str:
    choices = [v for v in pool if v != last_used] or pool
    return random.choice(choices)


def _load_presets() -> list[dict[str, Any]]:
    path = CONTENT_DIR / "preset_battles.json"
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def _load_goal_bank() -> list[dict[str, Any]]:
    path = CONTENT_DIR / "goal_bank.json"
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


@asynccontextmanager
async def lifespan(_: FastAPI):
    if PUBLIC_DEMO and (len(SESSION_SECRET) < 32 or not (FRONTEND_DIST / "index.html").is_file()):
        raise RuntimeError("公网模式需要至少 32 字符的 GAMBIT_SESSION_SECRET 和已构建的前端。")
    init_db()
    classroom.init_classroom()
    assignments.init_assignments()
    teahouse.init_teahouse()
    yield


app = FastAPI(
    title="知汐 (ZhiXi) API",
    version="3.5.0",
    lifespan=lifespan,
    docs_url=None if PUBLIC_DEMO else "/docs",
    redoc_url=None if PUBLIC_DEMO else "/redoc",
    openapi_url=None if PUBLIC_DEMO else "/openapi.json",
)
app.include_router(classroom.router)
app.include_router(assignments.router)
app.include_router(teaching_media.router)
app.include_router(learning_ai.router)
app.include_router(teahouse.router)

if PUBLIC_DEMO:
    app.add_middleware(PublicDemoMiddleware, secret=SESSION_SECRET)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=APP_ORIGINS,
        allow_credentials=True,
        allow_methods=["GET", "HEAD", "POST"],
        allow_headers=["Content-Type", "X-Teacher-Key", "Authorization"],
    )

    @app.exception_handler(RequestValidationError)
    async def public_validation_error(_request, _exc):
        return JSONResponse({"detail": "请求格式无效，请检查表单内容后重试。"}, status_code=422)
else:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )


@app.exception_handler(MathUnavailable)
async def math_unavailable(_request, exc):
    return JSONResponse({"detail": str(exc)}, status_code=503)


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "version": "3.5.1",
        "sympyReady": True,
        "visionConfigured": bool(VISION_API_KEY),
        "learningAiConfigured": bool(VISION_API_KEY),
        "visionModel": VISION_MODEL,
        "imageGenConfigured": bool(IMAGE_API_KEY),
        "imageModel": IMAGE_MODEL,
        "presetCount": len(_load_presets()),
        "goalBankCount": len(_load_goal_bank()),
    }


@app.get("/api/worlds")
def get_worlds() -> list[dict[str, Any]]:
    return WORLD_BIBLE


@app.get("/api/presets")
def get_presets() -> list[dict[str, Any]]:
    return [
        {
            "presetId": p["presetId"],
            "title": p["title"],
            "subtitle": p["subtitle"],
            "problemCount": len(p["problems"]),
        }
        for p in _load_presets()
    ]


@app.post("/api/vision/extract-problems", response_model=ExtractImageResponse)
def api_extract_problems(req: ExtractImageRequest) -> ExtractImageResponse:
    if not req.privacyMaskedConfirmed:
        raise HTTPException(status_code=400, detail="上传前请先裁剪并确认遮挡姓名与学号等个人信息。")
    try:
        return extract_problems_from_image(req.imageBase64)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=422, detail="题目识别解析失败，请换一张清晰图片重试。") from exc


@app.post("/api/vision/solve-math-image", response_model=SolveMathImageResponse)
def api_solve_math_image(req: SolveMathImageRequest) -> SolveMathImageResponse:
    if not req.privacyMaskedConfirmed:
        raise HTTPException(status_code=400, detail="上传前请先裁剪并确认遮挡姓名与学号等个人信息。")
    try:
        return solve_math_from_image(req.imageBase64, req.problemHint)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=422, detail="拍题精讲解析失败，请框选清晰单题后重试。") from exc


@app.post("/api/vision/recognize-answer", response_model=RecognizeAnswerResponse)
def api_recognize_answer(req: RecognizeAnswerRequest) -> RecognizeAnswerResponse:
    try:
        return recognize_answer_from_image(req.imageBase64, req.problemType)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=422, detail="手写答案识别失败，可使用公式键盘作答。") from exc


def _create_battle_from_inputs(
    title: str,
    source_type: str,
    inputs: list[ExtractedProblemInput],
    mode: BattleMode = "practice",
    sort_by_difficulty: bool = True,
    goal_text: str = "",
    *, assignment: tuple[str, str] | None = None,
) -> BattleStateResponse:
    computed_items: list[BattleProblemItem] = []
    supported = [(idx, raw) for idx, raw in enumerate(inputs) if raw.problemType != "unsupported"]
    verified = run_math("prepare", problems=[raw.model_dump() for _, raw in supported])
    for (orig_idx, raw), result in zip(supported, verified, strict=True):
        std = ComputedStandardAnswer.model_validate(result["standard"])
        diff = std.complexityScore
        piece = BLACK_PIECE_META[raw.problemType]
        area_id = AREA_BY_TYPE[raw.problemType][0]
        tangent_data = result["tangent"]
        mechanic_id = "tangent_calibration" if tangent_data is not None else "chess_question"

        computed_items.append(
            BattleProblemItem(
                problemId=f"prob-{uuid.uuid4().hex}",
                orderIndex=0,
                originalNumber=orig_idx + 1,
                problemType=raw.problemType,
                stem=raw.stem,
                exprSympy=std.exprSympy,
                variable=raw.variable or "x",
                lowerBound=raw.lowerBound,
                upperBound=raw.upperBound,
                estimatedDifficulty=diff,
                timeLimitSec=DIFFICULTY_TIME_SECONDS[diff],
                pieceName=piece["pieceName"],
                pieceRole=piece["pieceRole"],
                attackStyle=piece["attackStyle"],
                signatureDeath=piece["signatureDeath"],
                openingTaunt=raw.openingTaunt or piece["defaultOpening"],
                checkmateLine=piece["defaultCheckmate"],
                areaId=area_id,
                mechanicId=mechanic_id,  # type: ignore[arg-type]
                tangentData=tangent_data,
                hints=std.autoHints,
                standardAnswer=std,
                aiExplanation=build_verified_explanation(raw.stem, std),
            )
        )

    if not computed_items:
        raise HTTPException(status_code=400, detail="没有可进入棋局的支持题型（需包含求导、极值、凹凸拐点或定积分）。")

    if sort_by_difficulty:
        computed_items.sort(key=lambda item: item.estimatedDifficulty)
    for idx, item in enumerate(computed_items):
        item.orderIndex = idx
        item.status = "active" if idx == 0 else "pending"

    profile = get_profile()
    fallback_story = build_fallback_story(computed_items, goal_text)
    battle = BattleStateResponse(
        battleId=f"bat-{uuid.uuid4().hex[:10]}",
        title=title,
        sourceType=source_type,  # type: ignore[arg-type]
        mode=mode,
        goalText=goal_text,
        hp=5,
        maxHp=5,
        combo=0,
        maxCombo=0,
        currentIndex=0,
        totalProblems=len(computed_items),
        status="active",
        selectedTheme=profile.selectedTheme,
        storyPack=fallback_story,
        problems=computed_items,
    )
    meta: dict[str, Any] = {"lastMove": None, "lastCounter": None, "lastTimeout": None}
    if assignment:
        meta["assignment"] = assignment
    save_battle(battle, meta=meta)
    return battle


@app.post("/api/battles/start", response_model=BattleStateResponse)
def api_start_battle(req: StartBattleRequest, training: bool = False) -> BattleStateResponse:
    try:
        items, coach = adaptive_practice.choose(req) if training else (req.problems, None)
        battle = _create_battle_from_inputs(
            req.title,
            req.sourceType,
            items,
            mode=req.mode,
            sort_by_difficulty=req.sortByDifficulty,
            goal_text=req.goalText,
        )
        battle.trainingCoach = coach
        return battle
    except (HTTPException, MathUnavailable):
        raise
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"无法初始化棋局（表达式校验失败）: {exc}") from exc


@app.post("/api/goal/start", response_model=BattleStateResponse)
def api_start_goal_adventure(req: GoalAdventureRequest) -> BattleStateResponse:
    """Entry B: Goal-driven targeted adventure from verified problem bank (3–5 items)."""
    target_types: list[ProblemType] = list(req.selectedTypes)
    if not target_types:
        for ptype, keywords in GOAL_KEYWORD_MAP:
            if any(kw in req.goalText for kw in keywords):
                target_types.append(ptype)
    if not target_types:
        target_types = ["derivative", "extrema", "definite_integral"]

    desired_count = 3 if req.availableMinutes <= 15 else (4 if req.availableMinutes <= 30 else 5)
    bank = _load_goal_bank()
    pool = [item for item in bank if item["problemType"] in target_types] or bank
    inputs = _pick_classroom_problems(pool, target_types, desired_count)
    return _create_battle_from_inputs(
        title=f"目标冒险 · {req.goalText[:18]}",
        source_type="goal_adventure",
        inputs=inputs,
        mode=req.mode,
        sort_by_difficulty=True,
        goal_text=req.goalText,
    )


def _pick_classroom_problems(pool, target_types, desired_count) -> list[ExtractedProblemInput]:
    picked: list[dict[str, Any]] = []
    used_ids: set[str] = set()
    for ptype in target_types:
        cands = [item for item in pool if item["problemType"] == ptype and item["tempId"] not in used_ids]
        if cands and len(picked) < desired_count:
            chosen = cands[0]
            picked.append(chosen)
            used_ids.add(chosen["tempId"])
    for item in pool:
        if len(picked) >= desired_count:
            break
        if item["tempId"] not in used_ids:
            picked.append(item)
            used_ids.add(item["tempId"])

    return [ExtractedProblemInput.model_validate(item) for item in picked]


@app.post("/api/teacher/tasks", dependencies=[classroom.TeacherAccess])
def api_create_classroom_task(req: classroom.ClassroomTask):
    pool = [item for item in _load_goal_bank() if item["problemType"] in req.problemTypes]
    problems = _pick_classroom_problems(pool, req.problemTypes, req.count)
    if len(problems) != req.count:
        raise HTTPException(422, "所选题型的题库数量不足，请减少题数或增加题型。")
    return classroom.store_task(req, problems)


@app.api_route("/api/student/join/{task_code}", methods=["GET", "HEAD"], include_in_schema=False)
def classroom_landing(task_code: str):
    # Gateway-only rewrite of /?join=xxxxxx. Never grant access to the site root.
    classroom.load_task(task_code)
    index = FRONTEND_DIST / "index.html"
    if not index.is_file():
        raise HTTPException(503, "课堂页面尚未部署。")
    return FileResponse(index, headers={"Referrer-Policy": "no-referrer"})


@app.post("/api/teacher/tasks/{task_code}/start", response_model=BattleStateResponse)
def api_start_classroom_task(task_code: str, learner: assignments.Learner):
    task = classroom.load_task(task_code)
    inputs = [ExtractedProblemInput.model_validate(item) for item in json.loads(task["problems"])]
    return _create_battle_from_inputs(
        task["title"], "goal_adventure", inputs, mode=task["mode"],
        sort_by_difficulty=False, goal_text=task["teacher_note"], assignment=(task["code"], learner),
    )


@app.post("/api/stories", response_model=StoryPack)
def api_generate_story(req: StoryGenerateRequest) -> StoryPack:
    """Async Story Director: frontend loads board in 0s and fetches this asynchronously."""
    battle, _ = load_battle(req.battleId)
    if not battle:
        raise HTTPException(status_code=404, detail="对决不存在")
    story = generate_story_pack(battle.problems, req.goalText or battle.goalText)
    save_story(req.battleId, story)
    return story


@app.post("/api/presets/{preset_id}/start", response_model=BattleStateResponse)
def api_start_preset(preset_id: str, mode: BattleMode = "challenge") -> BattleStateResponse:
    presets = _load_presets()
    match = next((p for p in presets if p["presetId"] == preset_id), None)
    if not match:
        raise HTTPException(status_code=404, detail=f"未找到示范局: {preset_id}")
    inputs = [ExtractedProblemInput.model_validate(item) for item in match["problems"]]
    return _create_battle_from_inputs(match["title"], "preset", inputs, mode=mode)


@app.get("/api/battles/{battle_id}", response_model=BattleStateResponse)
def api_get_battle(battle_id: str) -> BattleStateResponse:
    battle, _ = load_battle(battle_id)
    if not battle:
        raise HTTPException(status_code=404, detail="对决不存在")
    return battle


@app.post("/api/battles/{battle_id}/adjust-difficulty", response_model=BattleStateResponse)
def api_adjust_difficulty(battle_id: str, req: AdjustDifficultyRequest) -> BattleStateResponse:
    battle, meta = load_battle(battle_id)
    if not battle:
        raise HTTPException(status_code=404, detail="对决不存在")
    target = next((p for p in battle.problems if p.problemId == req.problemId), None)
    if not target:
        raise HTTPException(status_code=404, detail="题目不存在")
    target.estimatedDifficulty = req.newDifficulty
    target.timeLimitSec = DIFFICULTY_TIME_SECONDS[req.newDifficulty]
    save_battle(battle, meta=meta)
    return battle


def _finalize_if_complete(battle: BattleStateResponse) -> dict[str, Any] | None:
    if any(p.status in ("pending", "active") for p in battle.problems):
        return None

    statuses = [p.repairStatus for p in battle.problems]
    if any(s in ("unresolved", "awaiting_confirmation") for s in statuses):
        ending: EndingType = "unresolved"
        ending_title = "秩序失守（待再战）"
    elif any(s == "assisted_repaired" for s in statuses):
        ending = "assisted"
        ending_title = "部分修复（待复测）"
    else:
        ending = "restored"
        ending_title = "阿克西姆完整修复"

    all_first_try_clean = all(
        p.repairStatus == "independently_repaired" and not p.viewedAnswer and p.hintsUnlocked == 0
        for p in battle.problems
    )
    if battle.mode == "challenge":
        if battle.hp == battle.maxHp and all_first_try_clean:
            stars = 3
            verdict = "完胜将死"
            trigger_full_execution = True
            trigger_failure_comic = False
        elif battle.hp > 0:
            stars = 2
            verdict = "稳健破局"
            trigger_full_execution = False
            trigger_failure_comic = False
        else:
            stars = 1
            verdict = "秩序失守"
            trigger_full_execution = False
            trigger_failure_comic = True
    else:
        stars = 3 if ending == "restored" else (2 if ending == "assisted" else 1)
        verdict = ending_title
        trigger_full_execution = False
        trigger_failure_comic = False

    battle.status = "completed"
    battle.stars = stars
    battle.endingType = ending
    newly_unlocked = record_battle_completed(battle.sourceType, stars if battle.mode == "challenge" else 2)

    ending_narrative = (
        battle.storyPack.endings.get(ending, ending_title)
        if battle.storyPack
        else ending_title
    )
    missed_topics = list(dict.fromkeys(p.pieceName for p in battle.problems if p.redMark))

    return {
        "stars": stars,
        "verdict": verdict,
        "endingType": ending,
        "endingTitle": ending_title,
        "endingNarrative": ending_narrative,
        "maxCombo": battle.maxCombo,
        "hpRemaining": battle.hp,
        "triggerFullExecution": trigger_full_execution,
        "triggerFailureComic": trigger_failure_comic,
        "missedTopics": missed_topics,
        "newlyUnlockedThemes": newly_unlocked,
    }


@app.post("/api/battles/{battle_id}/submit", response_model=SubmitAnswerResponse)
def api_submit_answer(battle_id: str, req: SubmitAnswerRequest) -> SubmitAnswerResponse:
    battle, meta = load_battle(battle_id)
    if not battle:
        raise HTTPException(status_code=404, detail="对决不存在")

    prob = next((p for p in battle.problems if p.problemId == req.problemId), None)
    if not prob:
        raise HTTPException(status_code=404, detail="题目不存在")
    if prob.status == "solved":
        raise HTTPException(status_code=409, detail="这道题已完成，请刷新战局。")

    # Parsing failure -> awaiting_confirmation, NEVER deducts HP or counts wrong!
    try:
        grade = run_math("grade", problem=prob.model_dump(), answer=req.studentAnswer)
    except ValueError as exc:
        prob.repairStatus = "awaiting_confirmation"
        save_battle(battle, meta=meta)
        return SubmitAnswerResponse(
            correct=False,
            awaitingConfirmation=True,
            normalizedStudent=req.studentAnswer,
            feedbackTitle="表达式待确认（未扣血）",
            feedbackDetail=f"系统未能解析你输入的数学表达式（{exc}），请检查括号或乘号后重新提交，本次不扣血、不计错。",
            hpRemaining=battle.hp,
            combo=battle.combo,
            redMarkAdded=False,
            animationEvent={"type": "none"},
            battleCompleted=False,
        )

    is_ok, norm_stu, feedback = grade["correct"], grade["normalized"], grade["feedback"]
    tangent_preview = grade["tangent"]
    combat_outcome = grade["outcome"]

    if is_ok:
        prob.status = "solved"
        if prob.viewedAnswer or prob.hintsUnlocked >= 2:
            prob.repairStatus = "assisted_repaired"
        elif prob.wrongAttempts > 0:
            prob.repairStatus = "corrected_repaired"
        else:
            prob.repairStatus = "independently_repaired"

        if battle.hp > 0:
            battle.combo += 1
            battle.maxCombo = max(battle.maxCombo, battle.combo)
        record_problem_solved(prob.problemType)

        next_idx = battle.currentIndex + 1
        if next_idx < battle.totalProblems:
            battle.currentIndex = next_idx
            battle.problems[next_idx].status = "active"

        move_variant = _pick_non_repeating(MOVE_VARIANTS, meta.get("lastMove"))
        meta["lastMove"] = move_variant
        combo_tier = min(3, max(1, battle.combo)) if battle.hp > 0 else 1

        settlement = _finalize_if_complete(battle)
        save_battle(battle, meta=meta, attempt=(prob.problemType, True), question=prob.originalNumber)
        return SubmitAnswerResponse(
            correct=True,
            normalizedStudent=norm_stu,
            feedbackTitle=f"{'弹反绝杀' if combat_outcome == 'parry_riposte' else '侧移突进破盾'} · 击破「{prob.pieceName}」",
            feedbackDetail=f"{feedback} {prob.checkmateLine}",
            hpRemaining=battle.hp,
            combo=battle.combo,
            redMarkAdded=False,
            tangentPreview=tangent_preview,
            animationEvent={
                "type": "white_advance_attack",
                "combatOutcome": combat_outcome,
                "moveVariant": move_variant,
                "attackVariant": prob.attackStyle,
                "deathVariant": prob.signatureDeath,
                "comboTier": combo_tier,
                "isCheckmate": settlement is not None,
            },
            battleCompleted=settlement is not None,
            settlement=settlement,
        )

    # Incorrect answer
    prob.wrongAttempts += 1
    prob.repairStatus = "unresolved"
    if battle.mode == "challenge":
        battle.hp = max(0, battle.hp - 1)
        battle.combo = 0
        if battle.hp == 0:
            battle.status = "defeated_continued"
    else:
        battle.combo = 0

    prob.redMark = True
    prob.hintsUnlocked = min(3, prob.hintsUnlocked + 1)
    next_hint = prob.hints[prob.hintsUnlocked - 1] if prob.hintsUnlocked <= len(prob.hints) else None

    add_wrong_notebook_entry(
        entry_id=f"wn-{prob.problemId}",
        battle_id=battle.battleId,
        problem_type=prob.problemType,
        stem=prob.stem,
        expr_sympy=prob.exprSympy,
        standard_display=prob.standardAnswer.standardDisplay,
        reason="作答错误（可订正后复盘消除红印）",
    )

    counter_variant = _pick_non_repeating(COUNTER_VARIANTS, meta.get("lastCounter"))
    meta["lastCounter"] = counter_variant
    rule_hint = grade["hint"]
    suspected = generate_mistake_diagnosis(prob.stem, prob.standardAnswer, norm_stu, req.processSummary)

    # Pre-warm story-aware failure comic in the background if Challenge HP drops to <= 2
    save_battle(battle, meta=meta, attempt=(prob.problemType, False), question=prob.originalNumber,
                mistake_tag=classroom.mistake_tag(prob.problemType, rule_hint))
    if battle.mode == "challenge" and battle.hp <= 2 and IMAGE_API_KEY:
        with _COMIC_LOCK:
            already = battle.battleId in _COMIC_CACHE
            if not already:
                _cache_comic(battle.battleId, generate_failure_comic_pack_placeholder(battle, []))
        if not already:
            missed_now = list(dict.fromkeys(p.pieceName for p in battle.problems if p.redMark))
            threading.Thread(
                target=copy_context().run,
                args=(_run_comic_generation_job, battle.battleId, missed_now),
                daemon=True,
            ).start()

    title_err = (
        f"进攻被「{prob.pieceName}」格挡弹开（思路很接近！）"
        if combat_outcome == "near_miss_blocked"
        else f"「{prob.pieceName}」看穿破绽 · 侧闪反击"
    )
    return SubmitAnswerResponse(
        correct=False,
        normalizedStudent=norm_stu,
        feedbackTitle=title_err,
        feedbackDetail=feedback,
        ruleMistakeHint=rule_hint,
        aiSuspectedMistake=suspected,
        hpRemaining=battle.hp,
        combo=battle.combo,
        redMarkAdded=True,
        nextHint=next_hint,
        tangentPreview=tangent_preview,
        animationEvent={
            "type": "black_counter",
            "combatOutcome": combat_outcome,
            "counterVariant": counter_variant,
            "hpRemaining": battle.hp,
        },
        battleCompleted=False,
    )


@app.post("/api/battles/{battle_id}/timeout", response_model=TimeoutEventResponse)
def api_timeout_event(battle_id: str, req: TimeoutEventRequest) -> TimeoutEventResponse:
    battle, meta = load_battle(battle_id)
    if not battle:
        raise HTTPException(status_code=404, detail="对决不存在")
    prob = next((p for p in battle.problems if p.problemId == req.problemId), None)
    if not prob:
        raise HTTPException(status_code=404, detail="题目不存在")
    if prob.status == "solved":
        raise HTTPException(status_code=409, detail="这道题已完成，请刷新战局。")

    prob.timeoutCount += 1
    if battle.mode == "challenge":
        battle.hp = max(0, battle.hp - 1)
        battle.combo = 0
        if battle.hp == 0:
            battle.status = "defeated_continued"

    prob.hintsUnlocked = min(3, prob.hintsUnlocked + 1)
    unlocked_hint = prob.hints[prob.hintsUnlocked - 1] if prob.hintsUnlocked <= len(prob.hints) else None
    reset_sec = max(60, prob.timeLimitSec // 2)

    red_added = False
    if battle.mode == "challenge" and prob.timeoutCount >= 2:
        prob.redMark = True
        red_added = True
        add_wrong_notebook_entry(
            entry_id=f"wn-{prob.problemId}",
            battle_id=battle.battleId,
            problem_type=prob.problemType,
            stem=prob.stem,
            expr_sympy=prob.exprSympy,
            standard_display=prob.standardAnswer.standardDisplay,
            reason="挑战模式超时两次以上",
        )

    timeout_variant = _pick_non_repeating(TIMEOUT_VARIANTS, meta.get("lastTimeout"))
    meta["lastTimeout"] = timeout_variant
    save_battle(battle, meta=meta)

    return TimeoutEventResponse(
        hpRemaining=battle.hp,
        combo=battle.combo,
        resetTimeSec=reset_sec,
        unlockedHint=unlocked_hint,
        redMarkAdded=red_added,
        animationEvent={
            "type": "black_timeout_strike" if battle.mode == "challenge" else "practice_pace_nudge",
            "combatOutcome": "timeout_overrun",
            "timeoutVariant": timeout_variant,
            "hpRemaining": battle.hp,
        },
    )


@app.post("/api/battles/{battle_id}/reveal-answer")
def api_reveal_answer(battle_id: str, req: RevealAnswerRequest) -> dict[str, Any]:
    battle, meta = load_battle(battle_id)
    if not battle:
        raise HTTPException(status_code=404, detail="对决不存在")
    prob = next((p for p in battle.problems if p.problemId == req.problemId), None)
    if not prob:
        raise HTTPException(status_code=404, detail="题目不存在")

    prob.viewedAnswer = True
    prob.redMark = True
    prob.hintsUnlocked = 3
    if prob.repairStatus == "pending":
        prob.repairStatus = "assisted_repaired"
    add_wrong_notebook_entry(
        entry_id=f"wn-{prob.problemId}",
        battle_id=battle.battleId,
        problem_type=prob.problemType,
        stem=prob.stem,
        expr_sympy=prob.exprSympy,
        standard_display=prob.standardAnswer.standardDisplay,
        reason="中途查看答案（已标残局红印）",
    )
    save_battle(battle, meta=meta)
    return {
        "problemId": prob.problemId,
        "standardDisplay": prob.standardAnswer.standardDisplay,
        "standardLatex": prob.standardAnswer.standardLatex,
        "explanation": prob.aiExplanation,
        "notice": prob.explanationNotice,
        "redMark": True,
    }


@app.post("/api/battles/{battle_id}/failure-comic/prepare", response_model=FailureComicPack)
def api_prepare_failure_comic(
    battle_id: str,
    req: FailureComicPrepareRequest,
    background_tasks: BackgroundTasks,
) -> FailureComicPack:
    """
    Pre-generate story-aware 4-panel failure comic in advance.
    If IMAGE_API_KEY is configured, kicks off async GPT/OpenAI image generation immediately
    and returns current status; otherwise returns instant story-scripted fallback panels.
    """
    battle, _ = load_battle(battle_id)
    if not battle:
        raise HTTPException(status_code=404, detail="对决不存在")

    topics = req.missedTopics or list(dict.fromkeys(p.pieceName for p in battle.problems if p.redMark))
    with _COMIC_LOCK:
        cached = _COMIC_CACHE.get(battle_id)
        if cached and (cached.status == "generating" or not req.forceRegenerate):
            return cached

    if not IMAGE_API_KEY:
        pack = generate_failure_comic_pack(battle, topics)
        with _COMIC_LOCK:
            _cache_comic(battle_id, pack)
        return pack

    # Return instant generating placeholder with story captions while GPT generates images in background
    placeholder = generate_failure_comic_pack_placeholder(battle, topics)
    with _COMIC_LOCK:
        cached = _COMIC_CACHE.get(battle_id)
        if cached and (cached.status == "generating" or not req.forceRegenerate):
            return cached
        _cache_comic(battle_id, placeholder)
    background_tasks.add_task(_run_comic_generation_job, battle_id, topics)
    return placeholder


def generate_failure_comic_pack_placeholder(
    battle: BattleStateResponse,
    missed_topics: list[str],
) -> FailureComicPack:
    from .vision_service import build_failure_comic_spec

    episode_title = (battle.storyPack.episodeTitle if battle.storyPack else battle.title) or "阿克西姆秩序之战"
    specs = build_failure_comic_spec(battle, missed_topics)
    return FailureComicPack(
        battleId=battle.battleId,
        status="generating",
        source="preset_fallback",
        modelUsed=IMAGE_MODEL,
        episodeTitle=episode_title,
        panels=[
            {
                "panelIndex": s["panelIndex"],
                "caption": s["caption"],
                "speaker": s["speaker"],
                "bubble": s["bubble"],
                "imageUrl": s["fallbackImage"],
                "promptSummary": s["promptSummary"],
                "source": "preset_fallback",
            }
            for s in specs
        ],
    )


@app.get("/api/battles/{battle_id}/failure-comic", response_model=FailureComicPack)
def api_get_failure_comic(battle_id: str) -> FailureComicPack:
    battle, _ = load_battle(battle_id)
    if not battle:
        raise HTTPException(status_code=404, detail="对决不存在")
    with _COMIC_LOCK:
        cached = _COMIC_CACHE.get(battle_id)
        if cached:
            return cached
    topics = list(dict.fromkeys(p.pieceName for p in battle.problems if p.redMark))
    return generate_failure_comic_pack(battle, topics)


@app.get("/api/wrong-notebook")
def api_wrong_notebook() -> list[dict[str, Any]]:
    return classroom.attach_reviews(list_wrong_notebook())


@app.post("/api/wrong-notebook/{entry_id}/clear")
def api_clear_red_mark(entry_id: str, review: SubmitAnswerRequest | None = None,
                       battleId: str = "", assisted: bool = False) -> dict[str, Any]:
    # Grade against the stored question without reopening a finished classroom battle.
    if review is not None:
        battle, _ = load_battle(battleId)
        prob = next((p for p in battle.problems if p.problemId == review.problemId
                     and "wn-" + p.problemId == entry_id), None) if battle else None
        if not prob:
            raise HTTPException(404, "未找到原题")
        try:
            result = run_math("grade", problem=prob.model_dump(), answer=review.studentAnswer)
        except ValueError:
            raise HTTPException(422, "请检查公式和括号，本次未计入复盘")
        passed = bool(result["correct"]) and not assisted
        if not record_review(entry_id, battleId, passed):
            raise HTTPException(404, "错题记录不存在")
        return {"correct": result["correct"], "cleared": passed, "entryId": entry_id}

    ok = clear_red_mark(entry_id)
    if not ok:
        raise HTTPException(status_code=404, detail="错题记录不存在")
    return {"cleared": True, "entryId": entry_id}


@app.get("/api/profile", response_model=ProfileSummaryResponse)
def api_get_profile() -> ProfileSummaryResponse:
    return get_profile()


@app.post("/api/profile/theme", response_model=ProfileSummaryResponse)
def api_select_theme(req: SelectThemeRequest) -> ProfileSummaryResponse:
    try:
        return select_theme(req.themeId)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# Serve built React frontend in production if dist/ exists
if FRONTEND_DIST.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")
