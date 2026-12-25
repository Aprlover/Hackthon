from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
import json
import logging
import re
import threading
import time
from typing import Any, Optional

from requests import Session, RequestException, Response

from .config import (
    IMAGE_API_KEY,
    IMAGE_BASE_URL,
    IMAGE_MODEL,
    IMAGE_TIMEOUT_SECONDS,
    LLM_TIMEOUT_SECONDS,
    VISION_ANSWER_MODEL,
    VISION_API_KEY,
    VISION_BASE_URL,
    VISION_FALLBACK_MODEL,
    VISION_MODEL,
)
from .math_worker import MathUnavailable, run_math
from .schemas import (
    BLACK_PIECE_META,
    BattleProblemItem,
    BattleStateResponse,
    ComputedStandardAnswer,
    ExtractImageResponse,
    ExtractedProblemInput,
    FailureComicPack,
    FailureComicPanel,
    ProblemType,
    RecognizeAnswerResponse,
    SolveMathImageResponse,
    SolvedMathProblemItem,
    SolvedMathStep,
    StoryMissionItem,
    StoryPack,
)


_LOG = logging.getLogger(__name__)


class ModelUnavailable(RuntimeError):
    pass


class _ModelGate:
    def __init__(self, service: str, concurrency: int) -> None:
        self.service = service
        self.slots = threading.BoundedSemaphore(concurrency)
        self.lock = threading.Lock()
        self.failures = 0
        self.retry_at = 0.0

    @contextmanager
    def request(self):
        with self.lock:
            if time.monotonic() < self.retry_at:
                raise ModelUnavailable("AI 服务暂不可用，请稍后再试。")
            if not self.slots.acquire(blocking=False):
                raise ModelUnavailable("AI 服务繁忙，请稍后再试。")
        started = time.monotonic()
        try:
            yield
        except (RequestException, KeyError, IndexError, TypeError, ValueError, ModelUnavailable) as exc:
            with self.lock:
                self.failures += 1
                if self.failures >= 3:
                    self.retry_at = time.monotonic() + 30
                    self.failures = 0
            _LOG.warning("%s failed (%s) after %.2fs", self.service, type(exc).__name__, time.monotonic() - started)
            raise ModelUnavailable("AI 服务暂不可用，请稍后再试。") from exc
        else:
            with self.lock:
                self.failures = 0
        finally:
            self.slots.release()


_VISION_GATE = _ModelGate("vision", 2)
_TEXT_GATE = _ModelGate("story and hint", 2)
_IMAGE_GATE = _ModelGate("comic image", 4)


class ModelTransport:
    """One mockable transport, with a separate connection pool on each worker."""
    def __init__(self):
        self._local = threading.local()

    def post(self, url: str, **kwargs) -> Response:
        if not hasattr(self._local, "session"):
            self._local.session = Session()
        return self._local.session.post(url, **kwargs)


requests = ModelTransport()


def _post_model(url: str, headers: dict, payload: dict, deadline: float) -> Response:
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise ModelUnavailable("AI 服务响应超时。")
    # Reuse per-thread persistent TCP/TLS connections via Session to cut 300-800ms handshake overhead safely.
    connect = min(3.0, remaining / 4)
    return requests.post(
        url, headers=headers, json=payload, timeout=(connect, remaining - connect),
        allow_redirects=False,
    )


def _strip_json_fences(text: str) -> str:
    s = text.strip()
    m = re.search(r"```(?:json)?\s*([\s\S]*?)```", s)
    if m:
        s = m.group(1).strip()
    # Extract outermost JSON object if VLM added leading/trailing prose
    start = s.find("{")
    end = s.rfind("}")
    if start != -1 and end > start:
        return s[start : end + 1]
    return s


# LaTeX commands starting with b/f/n/r/t whose single-backslash form is also a valid JSON escape
# (\b, \f, \n, \r, \t) and would silently turn into control characters during json.loads().
_JSON_AMBIGUOUS_LATEX_RE = re.compile(
    r"^(?:"
    r"b(?:eta|inom|ig[glmr]?|igg[glmr]?|ar|egin|ot|ullet|oldsymbol|f|oxed|ackslash|ecause)"
    r"|f(?:rac|orall|lat|rown)"
    r"|n(?:eq|abla|otin|u|atural|ewline|i|warrow|earrow|ot(?=[=\\<>]))"
    r"|r(?:ight|ho|ceil|floor|angle|m|arrow|ef|aisebox)"
    r"|t(?:an|anh|heta|imes|o|ext|ilde|au|op|riangle|herefore|frac|iny)"
    r")(?![a-zA-Z])"
)
_HEX4_RE = re.compile(r"^[0-9a-fA-F]{4}")


def _sanitize_json_latex_escapes(json_text: str) -> str:
    """Repair unescaped LaTeX backslashes inside JSON string literals without breaking valid JSON escapes."""
    out: list[str] = []
    in_string = False
    i = 0
    n = len(json_text)
    while i < n:
        ch = json_text[i]
        if not in_string:
            out.append(ch)
            if ch == '"':
                in_string = True
            i += 1
            continue

        if ch == '"':
            out.append(ch)
            in_string = False
            i += 1
            continue

        if ch == "\\" and i + 1 < n:
            nxt = json_text[i + 1]
            # Already escaped backslash or quote/slash: preserve verbatim
            if nxt in ("\\", '"', "/"):
                out.append("\\")
                out.append(nxt)
                i += 2
                continue
            # Valid \uXXXX unicode escape
            if nxt == "u" and i + 6 <= n and _HEX4_RE.match(json_text[i + 2 : i + 6]):
                out.append(json_text[i : i + 6])
                i += 6
                continue
            # Ambiguous \b \f \n \r \t: if followed by a known LaTeX command name, double-escape it!
            if nxt in ("b", "f", "n", "r", "t"):
                tail = json_text[i + 1 : i + 20]
                if _JSON_AMBIGUOUS_LATEX_RE.match(tail):
                    out.append("\\\\")
                    out.append(nxt)
                else:
                    out.append("\\")
                    out.append(nxt)
                i += 2
                continue
            # Any other escape (\a, \i, \s, \c, \l, \d, \p, \,, \;, \!, \{, \}, etc.) is invalid JSON -> double-escape
            out.append("\\\\")
            out.append(nxt)
            i += 2
            continue

        out.append(ch)
        i += 1
    return "".join(out)


def _restore_corrupted_latex_controls(text: str) -> str:
    """Belt-and-suspenders guard restoring control chars if a caller already decoded single-escaped LaTeX."""
    if not text:
        return ""
    text = re.sub(r"\x08(?=(?:eta|inom|ig|ar|egin|ot|ullet|oxed)\b)", r"\\b", text)
    text = re.sub(r"\x0c(?=(?:rac|orall)\b)", r"\\f", text)
    text = re.sub(r"\x09(?=(?:an|anh|heta|imes|o|ext|ilde|au|op|riangle|herefore|frac)\b)", r"\\t", text)
    text = re.sub(r"\x0d(?=(?:ight|ho|ceil|floor|angle)\b)", r"\\r", text)
    return text


def _parse_llm_json(raw: str) -> Any:
    """Parse JSON returned by an LLM/VLM while safely preserving LaTeX backslashes."""
    cleaned = _strip_json_fences(raw)
    sanitized = _sanitize_json_latex_escapes(cleaned)
    try:
        return json.loads(sanitized)
    except json.JSONDecodeError:
        # Fallback: try original cleaned text in case heuristics over-escaped
        return json.loads(cleaned)


def _clean_vlm_sympy_expr(raw: str) -> str:
    """Normalize common LaTeX / Unicode artifacts VLMs occasionally emit inside exprSympy."""
    s = (raw or "").strip()
    if not s:
        return ""
    s = s.strip("$").strip()
    # Strip leading f(x)= / y= / y'=
    s = re.sub(r"^[a-zA-Z]('|\(x\)|'\(x\))?\s*=\s*", "", s)
    # Convert simple \frac{a}{b} -> ((a)/(b))
    for _ in range(3):
        next_s = re.sub(r"\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}", r"((\1)/(\2))", s)
        if next_s == s:
            break
        s = next_s
    # Convert \sqrt{a} -> sqrt(a) (repeat for nested roots)
    for _ in range(3):
        next_s = re.sub(r"\\sqrt\s*\{([^{}]+)\}", r"sqrt(\1)", s)
        if next_s == s:
            break
        s = next_s
    # Convert e^{...} -> exp(...)
    s = re.sub(r"\be\s*\^\s*\{([^{}]+)\}", r"exp(\1)", s)
    s = re.sub(r"\be\s*\^\s*\(([^()]+)\)", r"exp(\1)", s)
    s = re.sub(r"\be\s*\^\s*([a-zA-Z0-9]+)", r"exp(\1)", s)
    # Common LaTeX commands -> SymPy (order longer tokens like \arctan before \tan)
    replacements = [
        (r"\left", ""),
        (r"\right", ""),
        (r"\cdot", "*"),
        (r"\times", "*"),
        (r"\arcsin", "asin"),
        (r"\arccos", "acos"),
        (r"\arctan", "atan"),
        (r"\arccot", "acot"),
        (r"\sin", "sin"),
        (r"\cos", "cos"),
        (r"\tan", "tan"),
        (r"\cot", "cot"),
        (r"\sec", "sec"),
        (r"\csc", "csc"),
        (r"\ln", "log"),
        (r"\log", "log"),
        (r"\pi", "pi"),
        ("π", "pi"),
        ("×", "*"),
        ("·", "*"),
        ("⋅", "*"),
        ("•", "*"),
        ("∙", "*"),
        ("−", "-"),
        ("–", "-"),
        ("{", "("),
        ("}", ")"),
        ("^", "**"),
    ]
    for old, new in replacements:
        s = s.replace(old, new)
    # Treat ASCII dot `.` between letters/tokens as multiplication (preserve decimals like 0.5)
    s = re.sub(r"([a-zA-Z)])\s*\.\s*([a-zA-Z0-9(])", r"\1*\2", s)
    s = re.sub(r"(\d)\s*\.\s*([a-zA-Z(])", r"\1*\2", s)
    # Wrap omitted function arguments e.g. `cos x**2` -> `cos(x**2)`, `sin 2x` -> `sin(2*x)`
    s = re.sub(
        r"\b(arcsin|arccos|arctan|arccot|asin|acos|atan|acot|sinh|cosh|tanh|sin|cos|tan|cot|sec|csc|ln|log)\s*(?!\()(-?(?:\d+(?:\.\d+)?\s*)?[a-zA-Z](?:\s*\*\*\s*(?:\([^()]+\)|-?[a-zA-Z0-9]+))?|-?\d+(?:\.\d+)?)",
        lambda m: f"{m.group(1)}({m.group(2).strip()})",
        s,
        flags=re.IGNORECASE,
    )
    return s.strip()


def _normalize_data_url(image_base64: str) -> str:
    raw = image_base64.strip()
    if raw.startswith("data:image/"):
        return raw
    return f"data:image/jpeg;base64,{raw}"


def _extract_message_text(content: Any) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts: list[str] = []
        for block in content:
            if isinstance(block, dict) and block.get("text"):
                parts.append(str(block["text"]))
            elif isinstance(block, str):
                parts.append(block)
        return "\n".join(parts)
    return str(content or "")


def _call_chat_completion(
    messages: list[dict[str, Any]],
    require_json: bool = True,
    *,
    max_tokens: Optional[int] = None,
    model_override: Optional[str] = None,
    text_budget: float | None = None,
) -> str:
    if not VISION_API_KEY:
        raise ModelUnavailable("识图功能尚未启用，可以使用内置棋局或公式键盘。")
    url = f"{VISION_BASE_URL}/chat/completions"
    headers = {
        "Authorization": f"Bearer {VISION_API_KEY}",
        "Content-Type": "application/json",
    }
    model_name = model_override or VISION_MODEL
    payload: dict[str, Any] = {
        "model": model_name,
        "messages": messages,
        "temperature": 0.1,
    }
    if max_tokens is not None:
        payload["max_tokens"] = max_tokens
    if "qwen" in model_name.lower():
        # Disable slow chain-of-thought on Qwen3.x multimodal calls: drops latency from >30s to ~1.5-3s
        payload["enable_thinking"] = False
    if require_json:
        payload["response_format"] = {"type": "json_object"}

    gate = _TEXT_GATE if text_budget is not None else _VISION_GATE
    deadline = time.monotonic() + min(LLM_TIMEOUT_SECONDS, text_budget or LLM_TIMEOUT_SECONDS)
    with gate.request():
        resp = _post_model(url, headers, payload, deadline)
        if resp.status_code == 400 and (require_json or "enable_thinking" in payload):
            payload.pop("response_format", None)
            if "enable_thinking" in resp.text:
                payload.pop("enable_thinking", None)
            resp = _post_model(url, headers, payload, deadline)
        if not 200 <= resp.status_code < 300:
            raise ModelUnavailable(f"Provider HTTP {resp.status_code}")
        data = resp.json()
        return _extract_message_text(data["choices"][0]["message"]["content"])


def generate_classroom_json(prompt: str, *, image: str | None = None, text_budget: float | None = None) -> dict:
    content: str | list[dict] = prompt
    if image:
        content = [{"type": "text", "text": prompt},
                   {"type": "image_url", "image_url": {"url": _normalize_data_url(image)}}]
    raw = _call_chat_completion([{"role": "user", "content": content}], text_budget=text_budget)
    data = _parse_llm_json(raw)
    if not isinstance(data, dict):
        raise ValueError("模型未返回 JSON 对象。")
    return data


# Ultra-lean prompt: cuts output tokens by ~70% for 2-4x faster multi-problem extraction across 7 calculus types!
EXTRACT_SYSTEM_PROMPT = """你是极速高等数学拆题引擎。从图片提取最多 8 道题目，严格输出极简 JSON（不要任何解释）。

支持 7 类一元微积分自动验算题型：
1. "derivative"：求一阶导数
2. "higher_derivative"：求 n 阶高阶导数（n>=2 填入 upperBound，如 "2" 或 "3"）
3. "extrema"：求单调区间/极值点
4. "inflection"：求凹凸区间/拐点
5. "definite_integral"：定积分（lowerBound 填下限，upperBound 填上限）
6. "indefinite_integral"：不定积分（exprSympy 填被积函数，不写 dx 和 +C）
7. "limit"：极限（lowerBound 填趋近点，如 "0"、"oo"、"-oo"、"1"；单侧极限在 upperBound 填 "+" 或 "-"，否则 null）
8. "unsupported"：证明题、级数、多元函数、微分方程、文字应用题等

极速输出规则：
- exprSympy 必须为合法 Python SymPy 表达式（*、**、exp()、log()、sqrt()、atan()、asin()、acos()、pi、oo）。
- 支持题型的 openingTaunt、unsupportedReason、aiUnverifiedSolution 一律留空 ""（后端自动补齐以节省耗时）。
- unsupported 题型写 <=20 字 unsupportedReason 与 <=180 字清晰的分步解题思路和最终结论。
- 严格返回：{"problems":[{"tempId":"q1","problemType":"indefinite_integral","stem":"题干","exprSympy":"x*sin(x)","variable":"x","lowerBound":null,"upperBound":null,"llmDifficultyEstimate":2,"unsupportedReason":"","aiUnverifiedSolution":""}]}"""


SUPPORTED_TYPES = {
    "derivative",
    "higher_derivative",
    "extrema",
    "inflection",
    "definite_integral",
    "indefinite_integral",
    "limit",
}


def extract_problems_from_image(image_base64: str) -> ExtractImageResponse:
    """Fast in-memory VLM extraction (uses fast Qwen3.8-flash with automatic fallback); never saves image."""
    data_url = _normalize_data_url(image_base64)
    messages = [
        {"role": "system", "content": EXTRACT_SYSTEM_PROMPT},
        {
            "role": "user",
            "content": [
                {"type": "text", "text": "极速提取图中高等数学题（最多8道），只返回JSON。"},
                {"type": "image_url", "image_url": {"url": data_url}},
            ],
        },
    ]
    used_model = VISION_MODEL
    if not VISION_API_KEY:
        raise ModelUnavailable("识图功能尚未启用，可以使用内置棋局或公式键盘。")
    try:
        raw = _call_chat_completion(messages, require_json=True, max_tokens=1600)
        parsed = _parse_llm_json(raw)
    except Exception:
        if VISION_FALLBACK_MODEL and VISION_FALLBACK_MODEL != VISION_MODEL:
            used_model = VISION_FALLBACK_MODEL
            raw = _call_chat_completion(
                messages, require_json=True, max_tokens=1800, model_override=VISION_FALLBACK_MODEL
            )
            parsed = _parse_llm_json(raw)
        else:
            raise
    items = parsed.get("problems", [])[:8]

    supported: list[ExtractedProblemInput] = []
    unsupported: list[ExtractedProblemInput] = []
    for idx, raw_item in enumerate(items):
        if not isinstance(raw_item, dict):
            continue
        raw_item = dict(raw_item)
        raw_item.setdefault("tempId", f"q{idx + 1}")
        for str_field in ("exprSympy", "openingTaunt", "unsupportedReason", "aiUnverifiedSolution"):
            if raw_item.get(str_field) is None:
                raw_item[str_field] = ""
        if raw_item.get("variable") in (None, ""):
            raw_item["variable"] = "x"
        if raw_item.get("llmDifficultyEstimate") is None:
            raw_item["llmDifficultyEstimate"] = 2
        if raw_item.get("problemType") not in SUPPORTED_TYPES and raw_item.get("problemType") != "unsupported":
            raw_item["problemType"] = "unsupported"
        if raw_item["problemType"] != "unsupported":
            raw_item["exprSympy"] = _clean_vlm_sympy_expr(str(raw_item.get("exprSympy", "")))
            if raw_item.get("lowerBound") is not None:
                raw_item["lowerBound"] = _clean_vlm_sympy_expr(str(raw_item["lowerBound"])).replace("∞", "oo")
            if raw_item.get("upperBound") is not None:
                ub = str(raw_item["upperBound"]).strip()
                raw_item["upperBound"] = ub if ub in ("+", "-") else _clean_vlm_sympy_expr(ub).replace("∞", "oo")
            if raw_item["problemType"] == "limit" and not raw_item.get("lowerBound"):
                raw_item["lowerBound"] = "0"
            if raw_item["problemType"] == "higher_derivative" and not raw_item.get("upperBound"):
                raw_item["upperBound"] = "2"

        item = ExtractedProblemInput.model_validate(raw_item)
        if item.problemType == "unsupported":
            if not item.unsupportedReason:
                item.unsupportedReason = "暂仅支持导数、高阶导数、极值、拐点、定积分、不定积分与极限自动验算。"
            unsupported.append(item)
        else:
            if not item.openingTaunt:
                item.openingTaunt = BLACK_PIECE_META[item.problemType]["defaultOpening"]
            supported.append(item)

    return ExtractImageResponse(
        supportedProblems=supported,
        unsupportedProblems=unsupported,
        modelUsed=used_model,
    )


SOLVE_ALL_MATH_SYSTEM_PROMPT = """你是严谨清晰的「全学科数学拍题精讲导师」。从图片中识别所有数学题（最多 4 道；支持全部数学题型：一元/多元微积分、证明题、微分方程、级数、线性代数、概率统计、解析几何、立体几何、函数方程、数列不等式、中小学数学与应用题等），直接给出教科书级分步解析，严格返回合法 JSON（不要 markdown 说明文字）。

输出格式要求（务必严格遵守键名，且 steps 必须包含 2~6 个真实推导步骤）：
{
  "problems": [
    {
      "id": "s1",
      "category": "微积分·极限与洛必达法则",
      "stem": "求极限 lim(x→0) (e^(2x) - 1 - 2x) / x²。",
      "stemLatex": "\\lim_{x \\to 0} \\frac{e^{2x} - 1 - 2x}{x^2}",
      "keyConcept": "识别 0/0 型未定式，连续应用洛必达法则（或二阶泰勒展开）求极限。",
      "steps": [
        {
          "stepTitle": "判别未定式类型",
          "reasoning": "当 x → 0 时，分子 e^(2x) - 1 - 2x → 0 且分母 x² → 0，属于 0/0 型未定式，满足洛必达法则条件。",
          "formulaLatex": "\\lim_{x \\to 0} (e^{2x} - 1 - 2x) = 0,\\quad \\lim_{x \\to 0} x^2 = 0"
        },
        {
          "stepTitle": "首次应用洛必达法则",
          "reasoning": "对分子、分母分别关于 x 求导，仍为 0/0 型，继续化简。",
          "formulaLatex": "\\lim_{x \\to 0} \\frac{2e^{2x} - 2}{2x} = \\lim_{x \\to 0} \\frac{e^{2x} - 1}{x}"
        },
        {
          "stepTitle": "等价无穷小代换得出结果",
          "reasoning": "利用 2x → 0 时 e^(2x) - 1 ~ 2x，直接求出最终极限值为 2。",
          "formulaLatex": "\\lim_{x \\to 0} \\frac{2x}{x} = 2"
        }
      ],
      "finalAnswer": "该极限的值为 2。",
      "finalAnswerLatex": "\\lim_{x \\to 0} \\frac{e^{2x} - 1 - 2x}{x^2} = 2",
      "pitfallWarning": "对 e^(2x) 求导切勿漏乘内层导数 2，且每次使用洛必达法则前都须确认仍为未定式。",
      "sympyCheck": null
    }
  ]
}

关键规则（务必严格执行）：
1. **文字字段与纯公式字段格式区分（极其重要）**：
   - `stem`、`keyConcept`、`steps[].stepTitle`、`steps[].reasoning`、`finalAnswer`、`pitfallWarning` 属于中文讲解字段：**必须使用人类可直接阅读的中文与常规数学符号**（如 x²、√(4-x²)、1/4、y ≥ 0、α、β、π、→、∞、[a, b]），**严禁出现 `$` 符号，严禁出现 `\frac`、`\sqrt`、`\bar`、`\int`、`\ge`、`\sin`、`\alpha` 等任何 LaTeX 反斜杠命令**！复杂公式统一放到 `stemLatex` 与 `formulaLatex` 中渲染。
   - `stemLatex`、`steps[].formulaLatex`、`finalAnswerLatex` 属于纯 KaTeX 公式字段：**不要**包含首尾 `$` 或 `$$`；单行公式尽量精简（过长的连等式请拆成多步或用 `\\begin{aligned}...\\end{aligned}` 换行），避免手机竖屏横向截断；纯文字证明结论时 `finalAnswerLatex` 可留空。
   - JSON 字符串中所有 LaTeX 反斜杠必须双写（如 `\\\\alpha`、`\\\\frac`、`\\\\tan`、`\\\\beta`、`\\\\int`）。
2. **禁止敷衍或省略步骤**：每道题必须在 `steps` 数组中给出 **2~6 步**实质推导，每步必须严格使用 `stepTitle`、`reasoning`、`formulaLatex` 三个字段；严禁只写 1 步，严禁写「证明见解析步骤」「略」等空话！
3. 若某题恰好属于一元微积分 7 类可符号验算题型（derivative / higher_derivative / extrema / inflection / definite_integral / indefinite_integral / limit），则把 sympyCheck 填为：
   {"problemType":"...","exprSympy":"合法SymPy表达式","variable":"x","lowerBound":null,"upperBound":null}
   （其余任意数学题型一律将 sympyCheck 设为 null，照常给出完整步骤与最终结论！）
4. 严禁虚构题目；若图片过于模糊无法辨认，返回 {"problems":[]}。"""


def _clip_str(val: Any, max_len: int, default: str = "") -> str:
    # Restore accidental \f/\t/\r/\b LaTeX controls BEFORE .strip() so leading \x0crac isn't trimmed!
    text = _restore_corrupted_latex_controls(str(val if val is not None else default)).strip()
    if not text:
        return default
    return text[:max_len]


def _strip_latex_delimiters(raw: Any, max_len: int) -> str:
    text = _clip_str(raw, max_len + 12, "")
    if not text:
        return ""
    text = re.sub(r"^\$+|\$+$", "", text).strip()
    text = re.sub(r"^\\\[|\\\]$", "", text).strip()
    text = re.sub(r"^\\\(|\\\)$", "", text).strip()
    return text[:max_len]


_SUP_MAP = str.maketrans("0123456789+-", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻")
_SUB_MAP = str.maketrans("0123456789", "₀₁₂₃₄₅₆₇₈₉")


def _replace_braced_cmd(text: str, cmd: str, handler) -> str:
    """Replace single-argument LaTeX commands like \\sqrt{...} or \\bar{...} with nested-brace support."""
    needle = "\\" + cmd
    out: list[str] = []
    i = 0
    n = len(text)
    while i < n:
        pos = text.find(needle, i)
        if pos == -1:
            out.append(text[i:])
            break
        after = pos + len(needle)
        # Ensure command boundary
        if after < n and text[after].isalpha():
            out.append(text[i:after])
            i = after
            continue
        out.append(text[i:pos])
        j = after
        while j < n and text[j] == " ":
            j += 1
        if j < n and text[j] == "{":
            depth = 1
            k = j + 1
            while k < n and depth > 0:
                if text[k] == "{":
                    depth += 1
                elif text[k] == "}":
                    depth -= 1
                k += 1
            if depth == 0:
                arg = text[j + 1 : k - 1]
                out.append(handler(arg))
                i = k
                continue
        out.append(needle)
        i = after
    return "".join(out)


def _replace_frac_cmds(text: str) -> str:
    """Convert \\frac{a}{b} / \\dfrac{a}{b} / \\tfrac{a}{b} into readable a/b."""
    def _wrap(part: str) -> str:
        p = part.strip()
        if any(op in p for op in ("+", "-", " ")) and not (p.startswith("(") and p.endswith(")")):
            return f"({p})"
        return p

    for cmd in ("dfrac", "tfrac", "frac"):
        needle = "\\" + cmd
        while True:
            pos = text.find(needle)
            if pos == -1:
                break
            j = pos + len(needle)
            if j < len(text) and text[j].isalpha():
                break
            args: list[str] = []
            cur = j
            ok = True
            for _ in range(2):
                while cur < len(text) and text[cur] == " ":
                    cur += 1
                if cur >= len(text) or text[cur] != "{":
                    ok = False
                    break
                depth = 1
                k = cur + 1
                while k < len(text) and depth > 0:
                    if text[k] == "{":
                        depth += 1
                    elif text[k] == "}":
                        depth -= 1
                    k += 1
                if depth != 0:
                    ok = False
                    break
                args.append(text[cur + 1 : k - 1])
                cur = k
            if not ok:
                break
            repl = f"{_wrap(args[0])}/{_wrap(args[1])}"
            text = text[:pos] + repl + text[cur:]
    return text


def _humanize_math_prose(raw: str, max_len: int = 600) -> str:
    """Convert leaked $...$ and LaTeX commands in prose fields into clean human-readable Unicode text."""
    s = _clip_str(raw, max_len + 240, "")
    if not s:
        return ""
    # Remove explicit inline/display math delimiters
    s = re.sub(r"(?<!\\)\$\$?", "", s)
    s = s.replace(r"\(", "").replace(r"\)", "").replace(r"\[", "").replace(r"\]", "")
    # Remove sizing / spacing commands
    s = re.sub(r"\\(?:left|right|big[glmr]?|Big[glmr]?|displaystyle|textstyle)(?![a-zA-Z])", "", s)
    s = re.sub(r"\\(?:qquad|quad|,|;|!)", " ", s)
    # Unwrap text / font wrappers
    for wrapper in ("text", "textrm", "textbf", "mathrm", "mathbf", "operatorname", "boxed"):
        s = _replace_braced_cmd(s, wrapper, lambda a: a)
    # Fractions & roots & overline/bar
    s = _replace_frac_cmds(s)
    s = _replace_braced_cmd(s, "sqrt", lambda a: f"√{a}" if len(a.strip()) == 1 else f"√({a.strip()})")
    s = _replace_braced_cmd(s, "bar", lambda a: f"{a.strip()}\u0304" if len(a.strip()) == 1 else f"mean({a.strip()})")
    s = _replace_braced_cmd(s, "overline", lambda a: f"{a.strip()}\u0304" if len(a.strip()) == 1 else f"({a.strip()})")
    # Integrals with bounds: \int_{a}^{b} or \int_a^b
    s = re.sub(
        r"\\int\s*_\{([^{}]+)\}\s*\^\{([^{}]+)\}",
        lambda m: f"∫({m.group(1)}→{m.group(2)}) ",
        s,
    )
    s = re.sub(
        r"\\int\s*_([a-zA-Z0-9])\s*\^([a-zA-Z0-9])",
        lambda m: f"∫({m.group(1)}→{m.group(2)}) ",
        s,
    )
    # Limits with subscript: \lim_{x \to 0^+}
    s = re.sub(r"\\lim\s*_\{([^{}]+)\}", r"lim(\1) ", s)
    # Common LaTeX symbols & Greek letters
    symbol_map = (
        (r"\\infty", "∞"),
        (r"\\to(?![a-zA-Z])", "→"),
        (r"\\rightarrow(?![a-zA-Z])", "→"),
        (r"\\Rightarrow(?![a-zA-Z])", "⇒"),
        (r"\\implies(?![a-zA-Z])", "⇒"),
        (r"\\iff(?![a-zA-Z])", "⇔"),
        (r"\\geq?(?![a-zA-Z])", " ≥ "),
        (r"\\leq?(?![a-zA-Z])", " ≤ "),
        (r"\\neq?(?![a-zA-Z])", " ≠ "),
        (r"\\approx(?![a-zA-Z])", " ≈ "),
        (r"\\sim(?![a-zA-Z])", " ~ "),
        (r"\\pm(?![a-zA-Z])", "±"),
        (r"\\times(?![a-zA-Z])", "×"),
        (r"\\cdot(?![a-zA-Z])", "·"),
        (r"\\in(?![a-zA-Z])", " ∈ "),
        (r"\\notin(?![a-zA-Z])", " ∉ "),
        (r"\\forall(?![a-zA-Z])", "∀"),
        (r"\\exists(?![a-zA-Z])", "∃"),
        (r"\\partial(?![a-zA-Z])", "∂"),
        (r"\\int(?![a-zA-Z])", "∫"),
        (r"\\sum(?![a-zA-Z])", "∑"),
        (r"\\prod(?![a-zA-Z])", "∏"),
        (r"\\alpha(?![a-zA-Z])", "α"),
        (r"\\beta(?![a-zA-Z])", "β"),
        (r"\\gamma(?![a-zA-Z])", "γ"),
        (r"\\delta(?![a-zA-Z])", "δ"),
        (r"\\Delta(?![a-zA-Z])", "Δ"),
        (r"\\theta(?![a-zA-Z])", "θ"),
        (r"\\lambda(?![a-zA-Z])", "λ"),
        (r"\\mu(?![a-zA-Z])", "μ"),
        (r"\\xi(?![a-zA-Z])", "ξ"),
        (r"\\pi(?![a-zA-Z])", "π"),
        (r"\\rho(?![a-zA-Z])", "ρ"),
        (r"\\sigma(?![a-zA-Z])", "σ"),
        (r"\\tau(?![a-zA-Z])", "τ"),
        (r"\\phi(?![a-zA-Z])", "φ"),
        (r"\\omega(?![a-zA-Z])", "ω"),
    )
    for pat, repl in symbol_map:
        s = re.sub(pat, repl, s)
    # Standard named functions (\sin, \cos, \tan, \ln, \log, \lim, \exp, ...)
    s = re.sub(
        r"\\(sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|sinh|cosh|tanh|ln|log|exp|lim|max|min|det|rank)(?![a-zA-Z])",
        r"\1",
        s,
    )
    # Escaped braces / pipes
    s = s.replace(r"\{", "{").replace(r"\}", "}").replace(r"\|", "‖")
    # Superscripts & subscripts for digits/signs
    s = re.sub(r"\^\{([0-9+-]+)\}", lambda m: m.group(1).translate(_SUP_MAP), s)
    s = re.sub(r"\^([0-9+-])", lambda m: m.group(1).translate(_SUP_MAP), s)
    s = re.sub(r"_\{([0-9]+)\}", lambda m: m.group(1).translate(_SUB_MAP), s)
    s = re.sub(r"_([0-9])", lambda m: m.group(1).translate(_SUB_MAP), s)
    # Clean up remaining braces around simple superscripts like e^{2x} -> e^(2x)
    s = re.sub(r"\^\{([^{}]+)\}", r"^(\1)", s)
    s = re.sub(r"_\{([^{}]+)\}", r"_(\1)", s)
    # Collapse excess spaces
    s = re.sub(r"[ \t]{2,}", " ", s)
    s = re.sub(r"\s+([，。；：、）)\]])", r"\1", s)
    s = re.sub(r"([（(\[])\s+", r"\1", s)
    return s.strip()[:max_len]


_HOLLOW_STEP_RE = re.compile(r"^(?:证明|推导|解答|过程)?见(?:解析|上述|上文|步骤)|^略[。.]?$")


def _first_nonempty_str(d: dict[str, Any], keys: tuple[str, ...], max_len: int, default: str = "") -> str:
    for k in keys:
        if k in d and d[k] is not None:
            val = _clip_str(d[k], max_len, "")
            if val:
                return val
    return default


def _extract_solved_steps(raw_item: dict[str, Any]) -> list[SolvedMathStep]:
    """Resiliently parse step arrays even when a VLM drifts on key names or emits string lists."""
    raw_steps: Any = None
    for key in ("steps", "solutionSteps", "solution_steps", "derivationSteps", "derivation", "analysisSteps", "process"):
        val = raw_item.get(key)
        if val:
            raw_steps = val
            break

    # If model returned a single multi-line string of numbered steps, split into step lines
    if isinstance(raw_steps, str):
        lines = [ln.strip() for ln in re.split(r"\n+(?=(?:步骤|\d+[\.、)）]|第[一二三四五六七八九十]+步))|\n{2,}", raw_steps) if ln.strip()]
        raw_steps = lines
    elif isinstance(raw_steps, dict):
        raw_steps = [raw_steps]
    elif not isinstance(raw_steps, list):
        raw_steps = []

    steps: list[SolvedMathStep] = []
    for s_idx, st in enumerate(raw_steps[:10]):
        if isinstance(st, str):
            text = _humanize_math_prose(st, 600)
            if text:
                steps.append(SolvedMathStep(stepTitle=f"步骤 {len(steps) + 1}", reasoning=text, formulaLatex=""))
            continue
        if not isinstance(st, dict):
            continue
        title = _humanize_math_prose(
            _first_nonempty_str(
                st,
                ("stepTitle", "step_title", "title", "heading", "name", "stage"),
                80,
                f"步骤 {len(steps) + 1}",
            ),
            80,
        )
        reasoning = _humanize_math_prose(
            _first_nonempty_str(
                st,
                ("reasoning", "explanation", "content", "description", "detail", "details", "text", "analysis", "process", "summary", "step"),
                600,
                "",
            ),
            600,
        )
        formula = _strip_latex_delimiters(
            _first_nonempty_str(st, ("formulaLatex", "formula_latex", "formula", "latex", "equation", "math", "expression"), 372, ""),
            360,
        )
        # Never discard a valid formula-only step!
        if not reasoning and formula:
            reasoning = f"按「{title}」展开计算与变形："
        if not reasoning:
            continue
        steps.append(SolvedMathStep(stepTitle=title, reasoning=reasoning, formulaLatex=formula))
    return steps


def _needs_step_repair(raw_items: list[Any]) -> bool:
    """Detect when a VLM returned problems with zero usable steps or a hollow placeholder."""
    valid_items = [item for item in raw_items[:4] if isinstance(item, dict) and _clip_str(item.get("stem"), 600)]
    if not valid_items:
        return False
    for item in valid_items:
        extracted = _extract_solved_steps(item)
        if len(extracted) == 0:
            return True
        if len(extracted) == 1 and _HOLLOW_STEP_RE.search(extracted[0].reasoning):
            return True
    return False


def solve_math_from_image(image_base64: str, problem_hint: str = "") -> SolveMathImageResponse:
    """Solve ANY math problem from a photo with step-by-step LaTeX and hybrid SymPy verification when applicable."""
    data_url = _normalize_data_url(image_base64)
    hint_line = f"补充说明：{problem_hint.strip()[:120]}。" if problem_hint.strip() else ""
    messages = [
        {"role": "system", "content": SOLVE_ALL_MATH_SYSTEM_PROMPT},
        {
            "role": "user",
            "content": [
                {"type": "text", "text": f"请识别图中数学题并给出完整 2~6 步精讲（最多4题），严格输出 JSON。{hint_line}"},
                {"type": "image_url", "image_url": {"url": data_url}},
            ],
        },
    ]
    used_model = VISION_MODEL
    if not VISION_API_KEY:
        raise ModelUnavailable("拍题解答服务尚未启用视觉模型，请先配置服务端模型或体验下方全题型示范解析。")
    try:
        raw = _call_chat_completion(messages, require_json=True, max_tokens=3000)
        parsed = _parse_llm_json(raw)
    except Exception:
        if VISION_FALLBACK_MODEL and VISION_FALLBACK_MODEL != VISION_MODEL:
            used_model = VISION_FALLBACK_MODEL
            raw = _call_chat_completion(
                messages, require_json=True, max_tokens=3000, model_override=VISION_FALLBACK_MODEL
            )
            parsed = _parse_llm_json(raw)
        else:
            raise

    raw_items = parsed.get("problems", []) if isinstance(parsed, dict) else []

    # Quality guard: if the primary VLM dropped `steps` or emitted hollow placeholders, automatically
    # retry once with the stronger fallback model (or an explicit corrective reminder) before accepting.
    if _needs_step_repair(raw_items):
        retry_model = VISION_FALLBACK_MODEL if (VISION_FALLBACK_MODEL and VISION_FALLBACK_MODEL != used_model) else None
        repair_messages = [
            {"role": "system", "content": SOLVE_ALL_MATH_SYSTEM_PROMPT},
            {
                "role": "user",
                "content": [
                    {
                        "type": "text",
                        "text": (
                            f"请识别图中数学题并给出完整分步精讲（最多4题）。"
                            f"务必在每题的 steps 数组中输出 2~6 个完整推导对象（严格包含 stepTitle、reasoning、formulaLatex），"
                            f"文字字段使用人类可读符号（不要出现 $ 或 \\frac 等 LaTeX 源码），复杂公式放入 formulaLatex，绝不可省略步骤或写「证明见解析步骤」。{hint_line}"
                        ),
                    },
                    {"type": "image_url", "image_url": {"url": data_url}},
                ],
            },
        ]
        try:
            retry_raw = _call_chat_completion(
                repair_messages, require_json=True, max_tokens=3000, model_override=retry_model
            )
            retry_parsed = _parse_llm_json(retry_raw)
            retry_items = retry_parsed.get("problems", []) if isinstance(retry_parsed, dict) else []
            if retry_items and not _needs_step_repair(retry_items):
                raw_items = retry_items
                if retry_model:
                    used_model = retry_model
        except Exception:
            pass

    solved_items: list[SolvedMathProblemItem] = []

    for idx, raw_item in enumerate(raw_items[:4]):
        if not isinstance(raw_item, dict):
            continue
        stem = _humanize_math_prose(str(raw_item.get("stem") or ""), 600)
        if not stem:
            continue

        steps = _extract_solved_steps(raw_item)
        key_concept = _humanize_math_prose(str(raw_item.get("keyConcept") or ""), 180)
        raw_final = _humanize_math_prose(str(raw_item.get("finalAnswer") or ""), 360)
        final_latex = _strip_latex_delimiters(raw_item.get("finalAnswerLatex"), 360)

        if not steps:
            # Avoid circular "核心推导: 证明见解析步骤" fallback; surface keyConcept if available
            fallback_reasoning = ""
            if key_concept and not _HOLLOW_STEP_RE.search(key_concept):
                fallback_reasoning = f"解题思路：{key_concept}"
            if raw_final and not _HOLLOW_STEP_RE.search(raw_final):
                fallback_reasoning = f"{fallback_reasoning}\n结论推导：{raw_final}".strip()
            if not fallback_reasoning:
                fallback_reasoning = "模型本次仅返回了简略结论，建议框选放大单题后重新拍题以获取完整分步推导。"
            steps.append(
                SolvedMathStep(
                    stepTitle="思路要点（简略）",
                    reasoning=fallback_reasoning[:600],
                    formulaLatex=final_latex,
                )
            )

        final_answer = raw_final or "见分步推导结论"
        if _HOLLOW_STEP_RE.search(final_answer) and final_latex:
            final_answer = f"由以上分步推导可得：{_humanize_math_prose(final_latex, 240)}。"
        sympy_verified = False
        verification_note = "由 AI 视觉与数学模型生成完整分步解析（未经过符号引擎自动验算），关键推导请结合教材或教师核验。"
        can_enter_battle = False
        battle_candidate: Optional[ExtractedProblemInput] = None

        # Hybrid SymPy verification whenever the problem falls inside our 7 verifiable calculus types
        check = raw_item.get("sympyCheck")
        if isinstance(check, dict) and check.get("problemType") in SUPPORTED_TYPES:
            expr_clean = _clean_vlm_sympy_expr(str(check.get("exprSympy") or ""))
            if expr_clean:
                ptype = str(check["problemType"])
                lb = check.get("lowerBound")
                ub = check.get("upperBound")
                lb_clean = _clean_vlm_sympy_expr(str(lb)).replace("∞", "oo") if lb not in (None, "") else None
                if ub not in (None, ""):
                    ub_s = str(ub).strip()
                    ub_clean = ub_s if ub_s in ("+", "-") else _clean_vlm_sympy_expr(ub_s).replace("∞", "oo")
                else:
                    ub_clean = None
                if ptype == "limit" and not lb_clean:
                    lb_clean = "0"
                if ptype == "higher_derivative" and not ub_clean:
                    ub_clean = "2"
                cand = ExtractedProblemInput(
                    tempId=f"solve-b{idx + 1}",
                    problemType=ptype,  # type: ignore[arg-type]
                    stem=stem[:400],
                    exprSympy=expr_clean[:200],
                    variable=_clip_str(check.get("variable"), 8, "x"),
                    lowerBound=lb_clean,
                    upperBound=ub_clean,
                    llmDifficultyEstimate=2,
                    openingTaunt=BLACK_PIECE_META[ptype]["defaultOpening"],
                )
                try:
                    prepared = run_math("prepare", problems=[cand.model_dump()])
                    if prepared:
                        std = ComputedStandardAnswer.model_validate(prepared[0]["standard"])
                        sympy_verified = True
                        final_answer = _clip_str(std.standardDisplay, 360, final_answer)
                        final_latex = _strip_latex_delimiters(std.standardLatex, 360) or final_latex
                        verification_note = "最终结果已由 SymPy 符号计算引擎独立验算；分步文字由 AI 梳理，请结合教材核验。"
                        can_enter_battle = True
                        battle_candidate = cand
                except (MathUnavailable, ValueError, TypeError, KeyError):
                    pass

        solved_items.append(
            SolvedMathProblemItem(
                id=_clip_str(raw_item.get("id"), 40, f"s{idx + 1}"),
                category=_clip_str(raw_item.get("category"), 48, "综合数学"),
                stem=stem,
                stemLatex=_strip_latex_delimiters(raw_item.get("stemLatex"), 420),
                keyConcept=key_concept,
                finalAnswer=final_answer,
                finalAnswerLatex=final_latex,
                steps=steps,
                pitfallWarning=_humanize_math_prose(str(raw_item.get("pitfallWarning") or ""), 260),
                sympyVerified=sympy_verified,
                verificationNote=verification_note,
                canEnterBattle=can_enter_battle,
                battleCandidate=battle_candidate,
            )
        )

    return SolveMathImageResponse(problems=solved_items, modelUsed=used_model)


def recognize_answer_from_image(image_base64: str, problem_type: ProblemType) -> RecognizeAnswerResponse:
    """Recognize student's handwritten final answer & brief step summary; never saves image."""
    data_url = _normalize_data_url(image_base64)
    type_hint = {
        "derivative": "请重点提取最终的导数表达式（SymPy语法，如 2*x*cos(x**2)）。",
        "higher_derivative": "请重点提取最终的高阶导数表达式（SymPy语法，如 6*x - 6）。",
        "extrema": "请重点提取学生得出的极值点横坐标（多个用英文逗号隔开，如 0, 2；若写无极值则返回 none）。",
        "inflection": "请重点提取学生得出的拐点横坐标（多个用英文逗号隔开，如 -1, 1；若写无拐点则返回 none）。",
        "definite_integral": "请重点提取定积分的最终结果（SymPy语法，如 pi 或 16/3）。",
        "indefinite_integral": "请重点提取不定积分的原函数表达式（不含+C，SymPy语法，如 -x*cos(x) + sin(x)）。",
        "limit": "请重点提取极限的最终值（SymPy语法，如 -1/6、1、0 或 oo）。",
    }[problem_type]

    prompt = (
        f"请识别学生手写作业照片中的解答。{type_hint}\n"
        "重要手写习惯转换规则（务必体现在 recognizedSympy 中）：\n"
        "1. 人类手写常省略函数括号：如 2x cos x^2、sin 2x、ln x、e^2x 必须严格转为 2*x*cos(x**2)、sin(2*x)、log(x)、exp(2*x)，绝不可误判为 cos(x)**2！\n"
        "2. 字母/函数间的点号（· 或 .）是乘号 *，不是小数点；如 2x·cos x^2 或 2x.cos x^2 必须转为 2*x*cos(x**2)。\n"
        "3. 三角/对数幂次：如 sin^2 x、sec^2(2x) 必须转为 (sin(x))**2、(sec(2*x))**2。\n"
        "4. 中文/简写习惯：tg/ctg/arctg 转为 tan/cot/atan，ln|x| 转为 log(Abs(x))，手写大写 X 转为小写 x，连笔像 los 的三角函数按上下文识别为 cos。\n"
        "严格返回 JSON：\n"
        '{"recognizedText": "学生最终答案原始写法", "recognizedSympy": "可由SymPy解析的标准格式", '
        '"processSummary": "用1-2句客观概括学生手写步骤，便于错因定位"}'
    )
    messages = [
        {"role": "user", "content": [{"type": "text", "text": prompt}, {"type": "image_url", "image_url": {"url": data_url}}]}
    ]
    raw = _call_chat_completion(
        messages,
        require_json=True,
        max_tokens=220,
        model_override=VISION_ANSWER_MODEL or None,
    )
    parsed = _parse_llm_json(raw)
    rec_text = str(parsed.get("recognizedText") or "").strip()
    rec_sympy_raw = str(parsed.get("recognizedSympy") or rec_text).strip()
    rec_sympy = (
        rec_sympy_raw
        if problem_type in ("extrema", "inflection") and rec_sympy_raw.lower() in ("none", "无")
        else _clean_vlm_sympy_expr(rec_sympy_raw)
    )
    return RecognizeAnswerResponse(
        recognizedText=rec_text,
        recognizedSympy=rec_sympy or rec_text,
        processSummary=str(parsed.get("processSummary") or "").strip(),
    )


def generate_mistake_diagnosis(
    stem: str,
    standard: ComputedStandardAnswer,
    student_answer: str,
    process_summary: str,
) -> Optional[str]:
    """Use LLM if configured to point out likely error step; falls back cleanly offline."""
    if not VISION_API_KEY:
        return None
    prompt = (
        f"题目：{stem}\n"
        f"SymPy 验算关键结果：{standard.standardDisplay}\n"
        f"学生提交答案：{student_answer}\n"
        f"学生手写步骤概要：{process_summary or '未提供手写过程'}\n"
        "请用 1-2 句温和、客观的中文指出最可能出错的步骤，不要直接剧透最终标准答案，不要嘲讽学生。"
    )
    try:
        return _call_chat_completion(
            [{"role": "user", "content": prompt}],
            require_json=False,
            text_budget=3.0,
        ).strip()
    except Exception:
        return None


def build_verified_explanation(stem: str, standard: ComputedStandardAnswer) -> str:
    """Deterministic SymPy-grounded explanation template (always accurate offline too)."""
    pt = standard.problemType
    st = standard.structured
    if pt == "derivative":
        return (
            f"1. 原函数：f(x) = {standard.exprSympy}\n"
            f"2. 应用基本求导公式与复合/乘积法则逐步展开。\n"
            f"3. SymPy 独立验算结果：f'(x) = {st['derivativeSympy']}"
        )
    if pt == "extrema":
        return (
            f"1. 一阶导数（SymPy 验算）：f'(x) = {st['firstDerivative']}\n"
            f"2. 令 f'(x) = 0 得实驻点：{', '.join(st['criticalPoints']) or '无实驻点'}\n"
            f"3. 二阶导数（SymPy 验算）：f''(x) = {st['secondDerivative']}，结合左右单调性变号检验。\n"
            f"4. 极值结论：{standard.standardDisplay}"
        )
    if pt == "inflection":
        return (
            f"1. 二阶导数（SymPy 验算）：f''(x) = {st['secondDerivative']}\n"
            f"2. 令 f''(x) = 0 得候选点：{', '.join(st['candidatePoints']) or '无实根'}\n"
            f"3. 逐点检验左右两侧 f''(x) 是否真正变号（不变号则非拐点）。\n"
            f"4. 拐点结论：{standard.standardDisplay}"
        )
    if pt == "higher_derivative":
        return (
            f"1. 原函数：f(x) = {standard.exprSympy}\n"
            f"2. 连续求导 {st['order']} 次（第 {st['order'] - 1} 阶参考：{st.get('prevDerivativeSympy', '')}）。\n"
            f"3. SymPy 独立验算结果：{st['derivativeSympy']}"
        )
    if pt == "indefinite_integral":
        return (
            f"1. 被积函数：{st['integrandSympy']}\n"
            f"2. 选用凑微分、三角代换或分部积分求取一个原函数，并对结果求导反查。\n"
            f"3. SymPy 独立验算原函数：{standard.standardDisplay}"
        )
    if pt == "limit":
        if st.get("doesNotExist"):
            return (f"从左侧趋近得到 {st['leftLimit']}，从右侧趋近得到 {st['rightLimit']}。"
                    "两侧极限不同，双侧极限不存在。").replace("-oo", "−∞").replace("oo", "+∞")
        return (
            f"1. 极限表达式：{standard.exprSympy}（当 x → {st['limitPoint']}）\n"
            f"2. 判别未定式类型，采用等价无穷小替换、泰勒展开或洛必达法则化简。\n"
            f"3. SymPy 独立验算极限值：{st['limitSympy']}"
        )
    return (
        f"1. 被积函数：{standard.exprSympy}，积分区间 [{st['lowerBound']}, {st['upperBound']}]\n"
        f"2. 原函数参考（SymPy 验算）：F(x) = {st['antiderivative']}\n"
        f"3. 按牛顿-莱布尼茨公式 F(b) - F(a) 计算得精确值：{st['exactSympy']}（≈ {st['floatValue']:.6g}）"
    )


AREA_BY_TYPE: dict[str, tuple[str, str]] = {
    "derivative": ("change_tower", "变化塔"),
    "higher_derivative": ("change_tower", "高阶变化塔"),
    "extrema": ("extrema_station", "极值控制站"),
    "inflection": ("curvature_corridor", "曲率廊道"),
    "definite_integral": ("integral_plant", "积分能源站"),
    "indefinite_integral": ("integral_plant", "原函数工坊"),
    "limit": ("change_tower", "无穷观测台"),
}


def build_fallback_story(problems: list[BattleProblemItem], goal_text: str = "") -> StoryPack:
    """Instant zero-latency deterministic StoryPack matching exact problem types."""
    types_present = list(dict.fromkeys(p.problemType for p in problems))
    areas_cn = "与".join(AREA_BY_TYPE[t][1] for t in types_present[:2])
    episode_title = f"失衡的{areas_cn}" if not goal_text else f"阿克西姆危机 · {goal_text[:16]}"
    opening = f"阿克西姆的{areas_cn}检测到逻辑异常，请秩序修复者逐一校准数学法则。"

    missions: list[StoryMissionItem] = []
    for idx, p in enumerate(problems):
        area_id, area_cn = AREA_BY_TYPE[p.problemType]
        missions.append(
            StoryMissionItem(
                problemId=p.problemId,
                areaId=area_id,
                title=f"阶段 {idx + 1} · 修复{area_cn}",
                brief=f"通过解决本题恢复{area_cn}的秩序运行。",
                openingTaunt=p.openingTaunt,
            )
        )

    return StoryPack(
        worldId="axiom",
        episodeTitle=episode_title,
        opening=opening,
        missions=missions,
        endings={
            "restored": f"{areas_cn}已全部恢复精准运转，阿克西姆秩序重归稳定。",
            "assisted": f"{areas_cn}已重新启动，标注红印的节点仍需后续独立复测。",
            "unresolved": f"{areas_cn}的异常尚未完全消除，谬误节点已录入错题本待再战。",
        },
        source="preset_fallback",
    )


def generate_story_pack(problems: list[BattleProblemItem], goal_text: str = "") -> StoryPack:
    """Controlled AI Story Director with strict Pydantic validation & instant fallback."""
    fallback = build_fallback_story(problems, goal_text)
    if not VISION_API_KEY:
        return fallback

    compact_probs = [
        {
            "problemId": p.problemId,
            "areaId": AREA_BY_TYPE[p.problemType][0],
            "problemType": p.problemType,
            "pieceName": p.pieceName,
            "difficulty": p.estimatedDifficulty,
        }
        for p in problems
    ]
    prompt = (
        "你是阿克西姆文明（数学秩序世界）的剧情导演。请根据给定题目列表生成短篇任务剧情 JSON。\n"
        f"学习目标：{goal_text or '高数作业秩序修复'}\n"
        f"题目列表：{json.dumps(compact_probs, ensure_ascii=False)}\n"
        "严格要求：\n"
        "1. 严禁修改 problemId 和 areaId，每个 problemId 必须恰好出现一次。\n"
        "2. 每条台词 <= 28 字，黑棋只自吹或针对数学陷阱，严禁嘲讽学生。\n"
        "3. 输出 JSON 格式：\n"
        '{"worldId":"axiom","episodeTitle":"<=18字","opening":"<=45字",'
        '"missions":[{"problemId":"...","areaId":"...","title":"<=14字","brief":"<=30字","openingTaunt":"<=26字"}],'
        '"endings":{"restored":"<=40字","assisted":"<=40字","unresolved":"<=40字"}}'
    )
    try:
        raw = _call_chat_completion([{"role": "user", "content": prompt}], require_json=True, text_budget=2.0)
        parsed = _parse_llm_json(raw)
        parsed["source"] = "llm"
        story = StoryPack.model_validate(parsed)
        expected_ids = [p.problemId for p in problems]
        if [m.problemId for m in story.missions] != expected_ids:
            return fallback
        return story
    except Exception:
        return fallback


def build_failure_comic_spec(
    battle: BattleStateResponse,
    missed_topics: list[str],
) -> list[dict[str, Any]]:
    """Build 4 story-aware comic panels & image prompts grounded in current battle story & mistakes."""
    episode_title = (battle.storyPack.episodeTitle if battle.storyPack else battle.title) or "阿克西姆秩序之战"
    opening = (battle.storyPack.opening if battle.storyPack else "") or "阿克西姆的数学设施发生失衡"
    areas = list(dict.fromkeys(AREA_BY_TYPE[p.problemType][1] for p in battle.problems))
    area_str = "、".join(areas[:2]) if areas else "变化塔"
    topic_str = "、".join(missed_topics) if missed_topics else "关键推导节点"
    goal_hint = battle.goalText or episode_title

    style_prefix = (
        "Crisp modern Persona-5 / anime cel-shaded graphic novel comic panel, "
        "dark obsidian navy, champagne gold, crimson & cyan accents, expressive lighting, "
        "NO text, NO speech bubbles, NO watermarks. Scene: "
    )

    return [
        {
            "panelIndex": 1,
            "caption": f"第一格 · {area_str}枢纽停转",
            "speaker": "铁笼谬误君主",
            "bubble": f"「在『{episode_title}』中护盾耗尽了——今晚的谬误，暂时守住了这片棋盘。」",
            "fallbackImage": "/assets/comic_fail_1.jpg",
            "promptSummary": f"《{episode_title}》{area_str}停转，铁笼谬误君主黑影笼罩棋盘",
            "imagePrompt": (
                f"{style_prefix}The grand golden clockwork gears and cyan astrolabe rings of "
                f"the mathematical metropolis Axiom ({area_str}, story: {opening}) grinding to a halt "
                f"with crimson alarm sparks as the imposing dark obsidian Iron Cage King looms over a marble chessboard."
            ),
        },
        {
            "panelIndex": 2,
            "caption": "第二格 · 定位失手节点",
            "speaker": "秩序修复者",
            "bubble": f"「可恶……在【{topic_str}】这里被陷阱带偏了节奏，护盾没扛住反击！」",
            "fallbackImage": "/assets/comic_fail_2.jpg",
            "promptSummary": f"秩序修复者针对「{topic_str}」失手，白车护盾出现裂纹",
            "imagePrompt": (
                f"{style_prefix}Close-up of a young scholar-mage in a dark navy coat with champagne-gold trim "
                f"kneeling beside a cracked white porcelain chess rook, analyzing shattered glowing crimson "
                f"mathematical curves representing a calculus trap ({topic_str}, goal: {goal_hint})."
            ),
        },
        {
            "panelIndex": 3,
            "caption": "第三格 · 残局红印入本",
            "speaker": "阿克西姆档案库",
            "bubble": f"「『{episode_title}』失误点已打上【残局红印】归档——别慌，SymPy 完整验算解析依然全部解锁！」",
            "fallbackImage": "/assets/comic_fail_3.jpg",
            "promptSummary": f"《公理法典》自动拓印「残局红印」封存错题与验算轨迹",
            "imagePrompt": (
                f"{style_prefix}Dramatic top-down comic close-up of an ancient dark-navy grimoire snapping open, "
                f"a glowing crimson chess-piece wax seal stamping onto illuminated parchment covered with "
                f"golden geometric calculus graphs and neat derivation lines."
            ),
        },
        {
            "panelIndex": 4,
            "caption": "第四格 · 重握白棋再战",
            "speaker": "秩序修复者",
            "bubble": f"「看懂 SymPy 推导步骤，下一局在{area_str}无伤把这些红印一个个全部洗掉！」",
            "fallbackImage": "/assets/comic_fail_4.jpg",
            "promptSummary": f"秩序修复者重握白车，眼神燃起青金光芒准备再战{area_str}",
            "imagePrompt": (
                f"{style_prefix}Determined comeback close-up of the young scholar-mage rising to his feet "
                f"with glowing cyan eyes, firmly gripping an intact white porcelain chess rook radiating bright "
                f"golden-cyan light against dark obsidian storm clouds above {area_str}."
            ),
        },
    ]
