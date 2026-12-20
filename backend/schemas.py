from __future__ import annotations

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field

ProblemType = Literal[
    "derivative",
    "higher_derivative",
    "extrema",
    "inflection",
    "definite_integral",
    "indefinite_integral",
    "limit",
]
UnsupportedType = Literal["unsupported"]
BattleMode = Literal["practice", "challenge"]
BattleStatus = Literal["active", "paused", "victory", "defeated_continued", "completed"]
RepairStatus = Literal[
    "pending",
    "independently_repaired",
    "corrected_repaired",
    "assisted_repaired",
    "unresolved",
    "awaiting_confirmation",
]
EndingType = Literal["restored", "assisted", "unresolved"]
ThemeId = Literal["obsidian_cyan", "black_gold", "crimson_flame"]

WORLD_BIBLE: list[dict[str, Any]] = [
    {
        "worldId": "axiom",
        "subject": "数学",
        "name": "阿克西姆文明",
        "subtitle": "由数学规律维持的秩序文明",
        "playerRole": "秩序修复者",
        "gameplay": "战棋式任务、切线与数学机关",
        "playable": True,
        "accent": "#00e5ff",
        "facilities": ["变化塔", "极值控制站", "曲率廊道", "积分能源站"],
    },
    {"worldId": "entropy", "subject": "物理", "name": "熵之星域", "subtitle": "能量与物理规律出现异常的星际文明", "playerRole": "星际工程师", "gameplay": "实验、计算、设备修复", "playable": False, "accent": "#f97316", "facilities": []},
    {"worldId": "cybermatrix", "subject": "Python", "name": "赛博矩阵", "subtitle": "由程序控制的未来数字城市", "playerRole": "系统架构师", "gameplay": "编程、调试、自动化", "playable": False, "accent": "#22d3ee", "facilities": []},
    {"worldId": "elementia", "subject": "化学", "name": "元素大陆", "subtitle": "由元素和物质反应构成的世界", "playerRole": "炼金研究员", "gameplay": "实验模拟、物质合成", "playable": False, "accent": "#a855f7", "facilities": []},
    {"worldId": "babel", "subject": "英语", "name": "巴别群岛", "subtitle": "不同文明因语言隔阂而失去联系", "playerRole": "文明使者", "gameplay": "翻译、交流、信息解读", "playable": False, "accent": "#38bdf8", "facilities": []},
    {"worldId": "chronos", "subject": "历史", "name": "时序档案馆", "subtitle": "历史时间线遭到破坏", "playerRole": "时间调查员", "gameplay": "事件排序、史料推理", "playable": False, "accent": "#eab308", "facilities": []},
    {"worldId": "eden", "subject": "生物", "name": "伊甸生态圈", "subtitle": "生态系统正在逐渐失衡", "playerRole": "生命研究员", "gameplay": "生态修复、生命研究", "playable": False, "accent": "#10b981", "facilities": []},
    {"worldId": "terra", "subject": "地理", "name": "万象大陆", "subtitle": "地形、气候与文明相互影响", "playerRole": "地理探索者", "gameplay": "地图探索、资源规划", "playable": False, "accent": "#14b8a6", "facilities": []},
    {"worldId": "ark", "subject": "建筑学", "name": "方舟之城", "subtitle": "一座需要不断修复和重建的城市", "playerRole": "城市设计师", "gameplay": "空间设计、结构分析", "playable": False, "accent": "#f43f5e", "facilities": []},
]

DIFFICULTY_TIME_SECONDS: dict[int, int] = {
    1: 180,   # 3 min
    2: 300,   # 5 min
    3: 480,   # 8 min
    4: 720,   # 12 min
    5: 1080,  # 18 min
}

BLACK_PIECE_META: dict[str, dict[str, str]] = {
    "derivative": {
        "pieceName": "链式幽灵象",
        "pieceRole": "bishop",
        "attackStyle": "tangent_laser",
        "signatureDeath": "formula_burst",
        "defaultOpening": "我把内层导数藏得很深，没人找得到。",
        "defaultCheckmate": "链式法则一层层剥开，一阶不漏。",
    },
    "extrema": {
        "pieceName": "伪极值骑士",
        "pieceRole": "knight",
        "attackStyle": "formula_blade",
        "signatureDeath": "shard_shatter",
        "defaultOpening": "导数为零的地方，我说是极小值就是极小值。",
        "defaultCheckmate": "二阶导一验，伪装就破了。",
    },
    "inflection": {
        "pieceName": "拐点幻影车",
        "pieceRole": "rook",
        "attackStyle": "grid_pillar",
        "signatureDeath": "crack_sink",
        "defaultOpening": "二阶导为零就是拐点，谁敢说不是？",
        "defaultCheckmate": "左右不变号，就不是拐点。",
    },
    "definite_integral": {
        "pieceName": "负面积窃贼",
        "pieceRole": "queen",
        "attackStyle": "integral_wave",
        "signatureDeath": "particle_dissolve",
        "defaultOpening": "轴下面的面积，我全都偷偷算成正的。",
        "defaultCheckmate": "定积分是代数和，正负分明。",
    },
    "indefinite_integral": {
        "pieceName": "原函数织影后",
        "pieceRole": "queen",
        "attackStyle": "integral_wave",
        "signatureDeath": "particle_dissolve",
        "defaultOpening": "想逆推我的原函数？别忘了换元与常数 C！",
        "defaultCheckmate": "求导一验即破，原函数现形。",
    },
    "limit": {
        "pieceName": "无穷逼近使",
        "pieceRole": "bishop",
        "attackStyle": "tangent_laser",
        "signatureDeath": "formula_burst",
        "defaultOpening": "0/0 未定式迷雾重重，你敢直面无穷逼近吗？",
        "defaultCheckmate": "等价无穷小与洛必达，一击洞穿极限。",
    },
    "higher_derivative": {
        "pieceName": "高阶连锁骑士",
        "pieceRole": "knight",
        "attackStyle": "formula_blade",
        "signatureDeath": "shard_shatter",
        "defaultOpening": "求完一阶还远远不够，连求高阶才见真章！",
        "defaultCheckmate": "逐阶求导丝毫不乱，高阶法则归位。",
    },
}


class ExtractedProblemInput(BaseModel):
    """Single problem parsed from a homework photo (editable by student in 1s confirm bar)."""

    tempId: str = Field(..., min_length=1, max_length=40)
    problemType: Literal[
        "derivative",
        "higher_derivative",
        "extrema",
        "inflection",
        "definite_integral",
        "indefinite_integral",
        "limit",
        "unsupported",
    ]
    stem: str = Field(..., min_length=2, max_length=400)
    exprSympy: str = Field(default="", max_length=200)
    variable: str = Field(default="x", max_length=8)
    lowerBound: Optional[str] = None
    upperBound: Optional[str] = None
    llmDifficultyEstimate: int = Field(default=2, ge=1, le=5)
    openingTaunt: str = Field(default="", max_length=60)
    unsupportedReason: str = Field(default="", max_length=160)
    aiUnverifiedSolution: str = Field(default="", max_length=1200)


class ExtractImageRequest(BaseModel):
    """Client sends cropped + privacy-masked JPEG/PNG base64; server NEVER stores image on disk."""

    imageBase64: str = Field(..., min_length=20)
    privacyMaskedConfirmed: bool = Field(
        default=True,
        description="Student confirmed name/student ID was cropped or masked before upload",
    )


class ExtractImageResponse(BaseModel):
    supportedProblems: list[ExtractedProblemInput]
    unsupportedProblems: list[ExtractedProblemInput]
    privacyNotice: str = "原图仅在内存中用于本次识别，未在服务器落盘保存。"
    modelUsed: str


class SolveMathImageRequest(BaseModel):
    """All-math photo solver request (supports any math topic, no game required; never saved on disk)."""

    imageBase64: str = Field(..., min_length=20)
    privacyMaskedConfirmed: bool = Field(
        default=True,
        description="Student confirmed name/student ID was cropped or masked before upload",
    )
    problemHint: str = Field(default="", max_length=160)


class SolvedMathStep(BaseModel):
    stepTitle: str = Field(..., min_length=1, max_length=80)
    reasoning: str = Field(..., min_length=1, max_length=600)
    formulaLatex: str = Field(default="", max_length=360)


class SolvedMathProblemItem(BaseModel):
    id: str = Field(..., min_length=1, max_length=40)
    category: str = Field(default="综合数学", max_length=48)
    stem: str = Field(..., min_length=1, max_length=600)
    stemLatex: str = Field(default="", max_length=420)
    keyConcept: str = Field(default="", max_length=180)
    finalAnswer: str = Field(..., min_length=1, max_length=360)
    finalAnswerLatex: str = Field(default="", max_length=360)
    steps: list[SolvedMathStep] = Field(default_factory=list, max_length=12)
    pitfallWarning: str = Field(default="", max_length=260)
    sympyVerified: bool = False
    verificationNote: str = Field(
        default="由 AI 视觉与数学模型生成完整分步解析（未经过符号引擎自动验算），关键推导请结合教材或教师核验。",
        max_length=220,
    )
    canEnterBattle: bool = False
    battleCandidate: Optional[ExtractedProblemInput] = None


class SolveMathImageResponse(BaseModel):
    problems: list[SolvedMathProblemItem] = Field(default_factory=list)
    privacyNotice: str = "原图仅在内存中用于本次识别后立即丢弃，未在服务器落盘保存。"
    modelUsed: str = ""


class ComputedStandardAnswer(BaseModel):
    problemType: ProblemType
    exprSympy: str
    exprLatex: str
    standardDisplay: str
    standardLatex: str
    structured: dict[str, Any]
    autoHints: list[str]
    verifiedBySympy: bool = True
    complexityScore: int = Field(ge=1, le=5)


class BattleProblemItem(BaseModel):
    problemId: str
    orderIndex: int
    problemType: ProblemType
    stem: str
    exprSympy: str
    variable: str = "x"
    lowerBound: Optional[str] = None
    upperBound: Optional[str] = None
    estimatedDifficulty: int = Field(ge=1, le=5)
    timeLimitSec: int = Field(ge=60, le=3600)
    pieceName: str
    pieceRole: str
    attackStyle: str
    signatureDeath: str
    openingTaunt: str
    checkmateLine: str
    hints: list[str]
    hintsUnlocked: int = Field(default=0, ge=0, le=3)
    status: Literal["pending", "active", "solved", "skipped"] = "pending"
    repairStatus: RepairStatus = "pending"
    areaId: str = "change_tower"
    mechanicId: Literal["chess_question", "tangent_calibration"] = "chess_question"
    tangentData: Optional[dict[str, Any]] = None
    originalNumber: int = 1
    wrongAttempts: int = 0
    timeoutCount: int = 0
    viewedAnswer: bool = False
    redMark: bool = False
    standardAnswer: ComputedStandardAnswer
    aiExplanation: str = ""
    explanationNotice: str = "关键结果已由 SymPy 验算，文字讲解由 AI 生成，请结合教材或教师核验。"


class AdaptivePractice(BaseModel):
    focus: Literal["chain", "product", "derivative", "higher_derivative", "extrema", "inflection",
                   "definite_integral", "indefinite_integral", "limit"]
    misses: int = Field(ge=0, le=20)
    clean: int = Field(ge=0, le=20)
    alternatives: list[ExtractedProblemInput] = Field(min_length=3, max_length=3)


class StartBattleRequest(BaseModel):
    adaptive: AdaptivePractice | None = None
    title: str = Field(default="今晚的高数作业", max_length=60)
    sourceType: Literal["preset", "photo_homework", "goal_adventure"] = "photo_homework"
    mode: BattleMode = "practice"
    sortByDifficulty: bool = True
    goalText: str = Field(default="", max_length=160)
    problems: list[ExtractedProblemInput] = Field(..., min_length=1, max_length=12)


class GoalAdventureRequest(BaseModel):
    goalText: str = Field(default="链式法则与极值判断", min_length=1, max_length=160)
    selectedTypes: list[ProblemType] = Field(default_factory=list)
    availableMinutes: int = Field(default=15, ge=5, le=90)
    mode: BattleMode = "practice"


class StoryMissionItem(BaseModel):
    problemId: str
    areaId: str
    title: str
    brief: str
    openingTaunt: str


class StoryPack(BaseModel):
    worldId: str = "axiom"
    episodeTitle: str
    opening: str
    missions: list[StoryMissionItem]
    endings: dict[EndingType, str]
    source: Literal["llm", "preset_fallback"] = "preset_fallback"


class StoryGenerateRequest(BaseModel):
    battleId: str
    goalText: str = Field(default="", max_length=160)


class AdjustDifficultyRequest(BaseModel):
    problemId: str
    newDifficulty: int = Field(..., ge=1, le=5)


class RecognizeAnswerRequest(BaseModel):
    imageBase64: str = Field(..., min_length=20)
    problemType: ProblemType


class RecognizeAnswerResponse(BaseModel):
    recognizedText: str
    recognizedSympy: str
    processSummary: str
    privacyNotice: str = "答案照片仅用于本次识别，未在服务器保存。"


class SubmitAnswerRequest(BaseModel):
    problemId: str
    studentAnswer: str = Field(..., min_length=1, max_length=300)
    processSummary: str = Field(default="", max_length=600)
    inputSource: Literal["photo_confirmed", "formula_keyboard"] = "formula_keyboard"


class SubmitAnswerResponse(BaseModel):
    correct: bool
    awaitingConfirmation: bool = False
    normalizedStudent: str
    feedbackTitle: str
    feedbackDetail: str
    ruleMistakeHint: Optional[str] = None
    aiSuspectedMistake: Optional[str] = None
    aiMistakeNotice: str = "错因定位由 AI 推测，未经形式化验证，仅供参考。"
    hpRemaining: int
    combo: int
    redMarkAdded: bool
    nextHint: Optional[str] = None
    tangentPreview: Optional[dict[str, Any]] = None
    animationEvent: dict[str, Any]
    battleCompleted: bool
    settlement: Optional[dict[str, Any]] = None


class FailureComicPanel(BaseModel):
    panelIndex: int
    caption: str
    speaker: str
    bubble: str
    imageUrl: str
    promptSummary: str = ""
    source: Literal["ai_generated", "preset_fallback"] = "preset_fallback"


class FailureComicPack(BaseModel):
    battleId: str
    status: Literal["ready", "generating", "fallback"] = "fallback"
    source: Literal["ai_generated", "preset_fallback"] = "preset_fallback"
    modelUsed: str = "preset_fallback"
    episodeTitle: str = ""
    panels: list[FailureComicPanel]


class FailureComicPrepareRequest(BaseModel):
    missedTopics: list[str] = Field(default_factory=list)
    forceRegenerate: bool = False


class TimeoutEventRequest(BaseModel):
    problemId: str


class TimeoutEventResponse(BaseModel):
    battleCompleted: bool = False
    settlement: Optional[dict[str, Any]] = None
    hpRemaining: int
    combo: int
    resetTimeSec: int
    unlockedHint: Optional[str]
    redMarkAdded: bool
    animationEvent: dict[str, Any]


class RevealAnswerRequest(BaseModel):
    problemId: str


class BattleStateResponse(BaseModel):
    trainingCoach: str | None = None
    battleId: str
    title: str
    sourceType: Literal["preset", "photo_homework", "goal_adventure"]
    mode: BattleMode = "practice"
    goalText: str = ""
    hp: int
    maxHp: int = 5
    combo: int
    maxCombo: int
    currentIndex: int
    totalProblems: int
    status: BattleStatus
    stars: Optional[int] = None
    endingType: Optional[EndingType] = None
    selectedTheme: ThemeId = "obsidian_cyan"
    storyPack: Optional[StoryPack] = None
    problems: list[BattleProblemItem]


class ProfileSummaryResponse(BaseModel):
    totalBattlesCompleted: int
    realHomeworkCompleted: int
    totalProblemsSolved: int
    specimenCabinet: dict[str, int]
    unlockedThemes: list[ThemeId]
    selectedTheme: ThemeId
    redMarkCount: int


class SelectThemeRequest(BaseModel):
    themeId: ThemeId
