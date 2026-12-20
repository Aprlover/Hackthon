from __future__ import annotations

import ast
import math
import operator
import re
from typing import Any, Optional

import sympy as sp
from sympy.parsing.sympy_parser import (
    convert_xor,
    implicit_multiplication_application,
    stringify_expr,
    standard_transformations,
)

from .schemas import ComputedStandardAnswer, ProblemType

TRANSFORMS = standard_transformations + (
    implicit_multiplication_application,
    convert_xor,
)

SAFE_LOCALS: dict[str, Any] = {
    "x": sp.Symbol("x", real=True),
    "t": sp.Symbol("t", real=True),
    "u": sp.Symbol("u", real=True),
    "pi": sp.pi,
    "π": sp.pi,
    "E": sp.E,
    "e": sp.E,
    "sin": sp.sin,
    "cos": sp.cos,
    "tan": sp.tan,
    "cot": sp.cot,
    "sec": sp.sec,
    "csc": sp.csc,
    "asin": sp.asin,
    "acos": sp.acos,
    "atan": sp.atan,
    "acot": sp.acot,
    "arcsin": sp.asin,
    "arccos": sp.acos,
    "arctan": sp.atan,
    "arccot": sp.acot,
    "exp": sp.exp,
    "ln": sp.log,
    "log": sp.log,
    "sqrt": sp.sqrt,
    "abs": sp.Abs,
    "Abs": sp.Abs,
    "oo": sp.oo,
    "inf": sp.oo,
    "infinity": sp.oo,
    "C": sp.Symbol("C", real=True),
    "sign": sp.sign,
    "erf": sp.erf,
    "Si": sp.Si,
    "Ci": sp.Ci,
    "sinh": sp.sinh,
    "cosh": sp.cosh,
    "tanh": sp.tanh,
    "atanh": sp.atanh,
}

NUMBER_FUNCTIONS = {"Integer": sp.Integer, "Float": sp.Float, "Rational": sp.Rational}
MATH_FUNCTIONS = {name: value for name, value in SAFE_LOCALS.items() if callable(value)}
MATH_FUNCTIONS.update(factorial=sp.factorial, factorial2=sp.factorial2)
BINARY_OPERATORS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
}
NONE_KEYWORDS = {"none", "null", "无", "没有", "无极值", "无拐点", "不存在", "empty", "∅"}


_SUPERSCRIPT_MAP = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺", "0123456789-+")
_SHORTHAND_FUNCS = (
    "arctan|arcsin|arccos|arccot|atan|asin|acos|acot|"
    "sinh|cosh|tanh|sqrt|sin|cos|tan|cot|sec|csc|exp|log|ln|abs"
)


def _sanitize_math_text(raw: str) -> str:
    s = raw.strip()
    if not s or len(s) > 220:
        raise ValueError("数学表达式为空或超出长度限制")
    # Convert Unicode superscripts (e.g. x² -> x^2, x⁻² -> x^(-2))
    s = re.sub(
        r"[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+",
        lambda m: (
            f"^({m.group(0).translate(_SUPERSCRIPT_MAP)})"
            if len(m.group(0)) > 1 or m.group(0).startswith("⁻")
            else f"^{m.group(0).translate(_SUPERSCRIPT_MAP)}"
        ),
        s,
    )
    # Common Chinese / Unicode operator normalization (including multiplication dots)
    s = (
        s.replace("−", "-")
        .replace("–", "-")
        .replace("—", "-")
        .replace("×", "*")
        .replace("·", "*")
        .replace("⋅", "*")
        .replace("•", "*")
        .replace("∙", "*")
        .replace("∗", "*")
        .replace("÷", "/")
        .replace("π", "pi")
        .replace("∞", "oo")
        .replace("（", "(")
        .replace("）", ")")
        .replace("［", "(")
        .replace("］", ")")
        .replace("[", "(")
        .replace("]", ")")
        .replace("｛", "{")
        .replace("｝", "}")
        .replace("，", ",")
        .replace("；", ",")
    )
    # Treat ASCII dot `.` as multiplication when NOT a decimal number (\d.\d)
    s = re.sub(r"([a-zA-Z)])\s*\.\s*([a-zA-Z0-9(])", r"\1*\2", s)
    s = re.sub(r"(\d)\s*\.\s*([a-zA-Z(])", r"\1*\2", s)
    # Absolute value: `ln|x|` -> `ln(abs(x))`, `|x-1|` -> `abs(x-1)`
    s = re.sub(r"\b(ln|log)\s*\|([^|]+)\|", r"\1(abs(\2))", s, flags=re.IGNORECASE)
    s = re.sub(r"\|([^|]+)\|", r"abs(\1)", s)
    # Square root `√x` / `√(x+1)`
    s = re.sub(r"√\s*\(", "sqrt(", s)
    s = re.sub(r"√\s*([a-zA-Z0-9]+)", r"sqrt(\1)", s)
    # Braced exponents `x^{2}` -> `x^(2)`
    s = re.sub(r"\^\s*\{([^{}]+)\}", r"^(\1)", s)
    # Chinese/Soviet-style trig & hyperbolic aliases
    s = re.sub(r"\barcctg\b", "arccot", s, flags=re.IGNORECASE)
    s = re.sub(r"\barctg\b", "arctan", s, flags=re.IGNORECASE)
    s = re.sub(r"\bctg\b", "cot", s, flags=re.IGNORECASE)
    s = re.sub(r"\btg\b", "tan", s, flags=re.IGNORECASE)
    s = re.sub(r"\bsh\b", "sinh", s, flags=re.IGNORECASE)
    s = re.sub(r"\bch\b", "cosh", s, flags=re.IGNORECASE)
    s = re.sub(r"\bth\b", "tanh", s, flags=re.IGNORECASE)
    # Split glued coefficient/variable before function names (e.g. `2xcosx^2` -> `2x*cosx^2`)
    s = re.sub(
        rf"([0-9xtuXTU)])({_SHORTHAND_FUNCS})",
        lambda m: f"{m.group(1)}*{m.group(2).lower()}",
        s,
        flags=re.IGNORECASE,
    )
    # Lowercase handwritten uppercase function names and X -> x
    s = re.sub(
        rf"\b({_SHORTHAND_FUNCS})(?=[\s(0-9xtuXTU^|-]|$)",
        lambda m: m.group(1).lower(),
        s,
        flags=re.IGNORECASE,
    )
    s = s.replace("X", "x")
    # Strip leading "y'=" or "f'(x)=" or "y=" if student pasted equation
    s = re.sub(r"^[a-zA-Z]('|\(x\)|'\(x\))?\s*=\s*", "", s)
    # Natural exponential shorthand: e^2x, e^-x, e^x^2
    s = re.sub(r"\be\s*\^\s*\(([^()]+)\)", r"exp(\1)", s)
    s = re.sub(
        r"\be\s*\^\s*(-?(?:\d+\s*)?[a-zA-Z](?:\s*\^\s*(?:\([^()]+\)|-?[a-zA-Z0-9]+))?|-?\d+)",
        r"exp(\1)",
        s,
    )
    # Trig/log power shorthand: `sin^2 x`, `cos^2(2x)`, `sec^2 x` -> `(sin(x))^(2)`
    s = re.sub(
        rf"\b({_SHORTHAND_FUNCS})\s*\^\s*(\([^()]+\)|-?\d+)\s*(\([^()]+\)|(?:\d+\s*)?[a-zA-Z](?:\s*\^\s*(?:\([^()]+\)|-?[a-zA-Z0-9]+))?)",
        lambda m: f"({m.group(1)}{m.group(3) if m.group(3).startswith('(') else '(' + m.group(3) + ')'})^{m.group(2) if m.group(2).startswith('(') else '(' + m.group(2) + ')'}",
        s,
    )
    # Omitted parentheses on function arguments: `2x cos x^2` -> `2x cos(x^2)`, `sin 2x` -> `sin(2x)`
    s = re.sub(
        rf"\b({_SHORTHAND_FUNCS})\s*(?!\()(-?(?:\d+(?:\.\d+)?\s*)?[a-zA-Z](?:\s*\^\s*(?:\([^()]+\)|-?[a-zA-Z0-9]+))?|-?\d+(?:\.\d+)?)",
        lambda m: f"{m.group(1)}({m.group(2).strip()})",
        s,
    )
    return s.strip()


def parse_math_expr(raw: str, var_name: str = "x") -> sp.Expr:
    cleaned = _sanitize_math_text(raw)
    if not re.fullmatch(r"[0-9a-zA-Z+*/^!(),. \t-]+", cleaned):
        raise ValueError("表达式包含不支持的数学符号")
    if not re.fullmatch(r"[a-zA-Z][a-zA-Z0-9]{0,7}", var_name) or var_name in MATH_FUNCTIONS:
        raise ValueError("变量名无效")
    locals_map = dict(SAFE_LOCALS)
    if var_name not in locals_map:
        locals_map[var_name] = sp.Symbol(var_name, real=True)
    try:
        # The SymPy transformations preserve implicit multiplication and caret notation.
        # Only interpret the mathematical AST we explicitly support.
        source = stringify_expr(cleaned, locals_map, NUMBER_FUNCTIONS, TRANSFORMS)
        tree = ast.parse(source, mode="eval")
        if sum(1 for _ in ast.walk(tree)) > 160:
            raise ValueError("表达式过于复杂")
        expr = _build_math_expr(tree.body, locals_map)
    except Exception as exc:
        raise ValueError("无法解析该数学表达式，请检查变量、括号和运算符") from exc
    return expr


def _build_math_expr(node: ast.AST, names: dict[str, Any]) -> sp.Expr:
    if isinstance(node, ast.Name) and isinstance(names.get(node.id), sp.Expr):
        return names[node.id]
    if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
        operand = _build_math_expr(node.operand, names)
        return -operand if isinstance(node.op, ast.USub) else operand
    if isinstance(node, ast.BinOp):
        left = _build_math_expr(node.left, names)
        right = _build_math_expr(node.right, names)
        if isinstance(node.op, ast.Pow):
            if right.is_number and (abs(right) <= 128) != sp.true:
                raise ValueError("指数超出范围")
            return left ** right
        if type(node.op) in BINARY_OPERATORS:
            return BINARY_OPERATORS[type(node.op)](left, right)
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and not node.keywords:
        name = node.func.id
        if name in NUMBER_FUNCTIONS and len(node.args) == 1:
            number = node.args[0]
            if isinstance(number, ast.Constant) and type(number.value) in (int, str):
                literal = str(number.value)
                if re.fullmatch(r"\d{0,16}(?:\.\d{1,16}|\.)?(?:[eE][+-]?\d{1,2})?", literal):
                    digits = int(literal) if isinstance(number.value, int) else literal
                    return NUMBER_FUNCTIONS[name](digits)
        if name in MATH_FUNCTIONS and 1 <= len(node.args) <= (2 if name in {"log", "ln"} else 1):
            args = [_build_math_expr(arg, names) for arg in node.args]
            if name in {"factorial", "factorial2"} and args[0].is_number:
                if (abs(args[0]) <= 100) != sp.true:
                    raise ValueError("阶乘参数超出范围")
            return MATH_FUNCTIONS[name](*args)
    raise ValueError("只支持一元数学表达式")


def _extract_finite_real_roots(expr: sp.Expr, var: sp.Symbol) -> list[sp.Expr]:
    """Find real roots of expr == 0 with clean deduplication."""
    if expr.is_zero:
        return []
    sol_set = sp.solveset(expr, var, domain=sp.S.Reals)
    if sol_set is sp.S.EmptySet:
        return []
    if not isinstance(sol_set, sp.FiniteSet):
        raise ValueError("候选点不构成可核验的有限集合，请交由教师核验。")
    roots = list(sol_set)

    # FiniteSet already deduplicates. Never silently discard unresolved or adjacent roots.
    ordered = sorted(roots, key=lambda r: float(sp.N(r)))
    if any(not math.isfinite(float(sp.N(r))) for r in ordered):
        raise ValueError("候选点无法可靠表示，请交由教师核验。")
    if any(abs(float(sp.N(b - a))) < 1e-5 for a, b in zip(ordered, ordered[1:])):
        raise ValueError("候选点间距过小，请交由教师核验。")
    return ordered


def _side_signs(expr: sp.Expr, var: sp.Symbol, root: sp.Expr) -> tuple[int, int]:
    """One-sided signs, independent of coefficient magnitude and a fixed sample radius."""
    if expr.is_polynomial(var):
        # Lowest nonzero degree of f(root+h) gives the multiplicity and orientation.
        poly = sp.Poly(expr.subs(var, var + root).expand(), var)
        for (degree,), coeff in reversed(poly.terms()):
            coeff = sp.simplify(coeff)
            if coeff.is_zero:
                continue
            if (coeff.is_positive or coeff.is_negative) and degree > 0:
                right = 1 if coeff.is_positive else -1
                return (-right if degree % 2 else right), right
            break
    left = sp.limit(sp.sign(expr), var, root, dir="-")
    right = sp.limit(sp.sign(expr), var, root, dir="+")
    if left not in (-1, 1) or right not in (-1, 1):
        raise ValueError("候选点附近的符号无法可靠确定，请交由教师核验。")
    return int(left), int(right)


def _real_limit(expr: sp.Expr, var: sp.Symbol, point: sp.Expr, direction: str) -> sp.Expr:
    value = sp.simplify(sp.limit(expr, var, point, dir=direction))
    if value.is_extended_real is not True or value.has(sp.Limit, sp.AccumBounds, sp.zoo, sp.nan):
        raise ValueError("极限无法可靠确定，请交由教师核验。")
    return value


def compute_complexity_score(
    problem_type: ProblemType,
    expr: sp.Expr,
    result_expr: Optional[sp.Expr] = None,
    llm_hint: int = 2,
) -> int:
    """Three-factor difficulty score (1..5): type base + SymPy AST complexity + LLM reference."""
    base_map = {
        "derivative": 1.1,
        "higher_derivative": 1.7,
        "extrema": 1.9,
        "inflection": 2.2,
        "definite_integral": 2.4,
        "indefinite_integral": 2.2,
        "limit": 1.9,
    }
    score = base_map.get(problem_type, 2.0)

    ops = int(sp.count_ops(expr))
    if result_expr is not None:
        ops += int(sp.count_ops(result_expr)) // 2

    if ops >= 14:
        score += 1.6
    elif ops >= 8:
        score += 1.0
    elif ops >= 4:
        score += 0.4

    # Transcendental / product / composition bump
    has_trans = expr.has(sp.sin, sp.cos, sp.tan, sp.exp, sp.log)
    has_mul_var = isinstance(expr, sp.Mul) and sum(1 for a in expr.args if a.free_symbols) >= 2
    if has_trans:
        score += 0.45
    if has_mul_var:
        score += 0.55

    blended = 0.72 * score + 0.28 * float(llm_hint)
    return max(1, min(5, int(round(blended))))


def compute_standard_answer(
    problem_type: ProblemType,
    expr_raw: str,
    var_name: str = "x",
    lower_bound: Optional[str] = None,
    upper_bound: Optional[str] = None,
    llm_difficulty: int = 2,
) -> ComputedStandardAnswer:
    var = sp.Symbol(var_name, real=True)
    expr = parse_math_expr(expr_raw, var_name)
    expr_latex = sp.latex(expr)

    if problem_type == "derivative":
        f1 = sp.simplify(sp.diff(expr, var))
        complexity = compute_complexity_score(problem_type, expr, f1, llm_difficulty)
        hints = [
            f"方向提示：先观察函数 {expr_raw} 的外层运算结构（和差、乘积还是复合函数），选准求导法则。",
            "关键线索：若存在复合结构 f(g(x))，求导必须乘以内层导数 g'(x)；乘积则按 (uv)' = u'v + uv' 展开。",
            f"局部推导：由 SymPy 核验得 f'({var_name}) = {f1}，请对照你的化简形式检查符号与系数。",
        ]
        return ComputedStandardAnswer(
            problemType=problem_type,
            exprSympy=str(expr),
            exprLatex=expr_latex,
            standardDisplay=str(f1),
            standardLatex=sp.latex(f1),
            structured={"derivativeSympy": str(f1)},
            autoHints=hints,
            verifiedBySympy=True,
            complexityScore=complexity,
        )

    if problem_type == "extrema":
        f1 = sp.simplify(sp.diff(expr, var))
        f2 = sp.simplify(sp.diff(f1, var))
        crit_roots = _extract_finite_real_roots(f1, var)
        extrema_list: list[dict[str, Any]] = []
        for r in crit_roots:
            rv = float(sp.N(r))
            yv = float(sp.N(expr.subs(var, r)))
            left_s, right_s = _side_signs(f1, var, r)
            kind = {(1, -1): "max", (-1, 1): "min"}.get((left_s, right_s))
            if kind is not None:
                extrema_list.append(
                    {
                        "x": str(r),
                        "xFloat": round(rv, 6),
                        "y": str(sp.simplify(expr.subs(var, r))),
                        "yFloat": round(yv, 6),
                        "kind": kind,
                    }
                )

        if extrema_list:
            disp = ", ".join(
                f"x={item['x']} ({'极大值' if item['kind'] == 'max' else '极小值'} y={item['y']})"
                for item in extrema_list
            )
            latex_disp = ",\\; ".join(
                f"x={sp.latex(sp.sympify(item['x']))}" for item in extrema_list
            )
        else:
            disp = "无极值 (none)"
            latex_disp = r"\text{无极值}"

        complexity = compute_complexity_score(problem_type, expr, f1, llm_difficulty)
        hints = [
            "方向提示：先求一阶导数 f'(x) 并解方程 f'(x) = 0 找出全部驻点。",
            f"关键线索：一阶导 f'({var_name}) = {f1}，二阶导 f''({var_name}) = {f2}；注意 f'(x₀)=0 不一定就是极值点！",
            f"局部推导：检查驻点处二阶导符号（或左右一阶导变号），验算得极值结论为：{disp}。",
        ]
        return ComputedStandardAnswer(
            problemType=problem_type,
            exprSympy=str(expr),
            exprLatex=expr_latex,
            standardDisplay=disp,
            standardLatex=latex_disp,
            structured={
                "firstDerivative": str(f1),
                "secondDerivative": str(f2),
                "criticalPoints": [str(r) for r in crit_roots],
                "extremaPoints": extrema_list,
            },
            autoHints=hints,
            verifiedBySympy=True,
            complexityScore=complexity,
        )

    if problem_type == "inflection":
        f1 = sp.simplify(sp.diff(expr, var))
        f2 = sp.simplify(sp.diff(f1, var))
        cand_roots = _extract_finite_real_roots(f2, var)
        inflection_list: list[dict[str, Any]] = []
        for r in cand_roots:
            rv = float(sp.N(r))
            left_s, right_s = _side_signs(f2, var, r)
            if left_s != right_s:
                yv = sp.simplify(expr.subs(var, r))
                inflection_list.append(
                    {
                        "x": str(r),
                        "xFloat": round(rv, 6),
                        "y": str(yv),
                        "yFloat": round(float(sp.N(yv)), 6),
                    }
                )

        if inflection_list:
            disp = ", ".join(f"x={item['x']} (y={item['y']})" for item in inflection_list)
            latex_disp = ",\\; ".join(
                f"x={sp.latex(sp.sympify(item['x']))}" for item in inflection_list
            )
        else:
            disp = "无拐点 (none)"
            latex_disp = r"\text{无拐点}"

        complexity = compute_complexity_score(problem_type, expr, f2, llm_difficulty)
        hints = [
            "方向提示：先求二阶导数 f''(x)，解方程 f''(x) = 0 找出可能的拐点候选位置。",
            f"关键线索：二阶导 f''({var_name}) = {f2}；务必检验候选点左右两侧 f''(x) 是否真正发生正负变号！",
            f"局部推导：经左右变号核验，真正拐点为：{disp}。",
        ]
        return ComputedStandardAnswer(
            problemType=problem_type,
            exprSympy=str(expr),
            exprLatex=expr_latex,
            standardDisplay=disp,
            standardLatex=latex_disp,
            structured={
                "secondDerivative": str(f2),
                "candidatePoints": [str(r) for r in cand_roots],
                "inflectionPoints": inflection_list,
            },
            autoHints=hints,
            verifiedBySympy=True,
            complexityScore=complexity,
        )

    if problem_type == "higher_derivative":
        order = 2
        for raw_ord in (upper_bound, lower_bound):
            if raw_ord is not None and str(raw_ord).strip().isdigit():
                order = max(2, min(5, int(str(raw_ord).strip())))
                break
        fn = sp.simplify(sp.diff(expr, var, order))
        f_prev = sp.simplify(sp.diff(expr, var, order - 1))
        complexity = compute_complexity_score(problem_type, expr, fn, llm_difficulty)
        hints = [
            f"方向提示：本题要求计算 {order} 阶导数，需要连续对 {var_name} 求导 {order} 次。",
            f"关键线索：先求出第 {order - 1} 阶导数 f^({order - 1})({var_name}) = {f_prev}，再对其求一次导。",
            f"局部推导：SymPy 验算得 {order} 阶导数为 {fn}，请核对符号与幂次系数。",
        ]
        return ComputedStandardAnswer(
            problemType=problem_type,
            exprSympy=str(expr),
            exprLatex=rf"\frac{{d^{order}}}{{d{var_name}^{order}}}\left({expr_latex}\right)",
            standardDisplay=str(fn),
            standardLatex=sp.latex(fn),
            structured={"order": order, "derivativeSympy": str(fn), "prevDerivativeSympy": str(f_prev)},
            autoHints=hints,
            verifiedBySympy=True,
            complexityScore=complexity,
        )

    if problem_type == "indefinite_integral":
        try:
            antideriv = sp.simplify(sp.integrate(expr, var))
        except Exception:
            antideriv = sp.Integral(expr, var)
        if isinstance(antideriv, sp.Integral) or antideriv.has(sp.Integral):
            disp = f"∫({expr})d{var_name}（由求导验算判定）"
            std_latex = rf"\int \left({expr_latex}\right)\,d{var_name}"
            antideriv_str = ""
        else:
            disp = f"{antideriv} + C"
            std_latex = rf"{sp.latex(antideriv)} + C"
            antideriv_str = str(antideriv)
        complexity = compute_complexity_score(problem_type, expr, antideriv if antideriv_str else None, llm_difficulty)
        hints = [
            f"方向提示：先观察被积函数 {expr_raw} 是否适合凑微分（第一换元法）、三角代换或分部积分。",
            "关键线索：写完原函数后，顺手对自己的答案求一次导，能还原回被积函数就 100% 正确！",
            f"局部推导：SymPy 参考原函数为 {disp}（作答时 +C 可写可不写，系统会自动对答案求导验算）。",
        ]
        return ComputedStandardAnswer(
            problemType=problem_type,
            exprSympy=str(expr),
            exprLatex=rf"\int \left({expr_latex}\right)\,d{var_name}",
            standardDisplay=disp,
            standardLatex=std_latex,
            structured={"integrandSympy": str(expr), "antiderivativeSympy": antideriv_str},
            autoHints=hints,
            verifiedBySympy=True,
            complexityScore=complexity,
        )

    if problem_type == "limit":
        pt_raw = (lower_bound or "0").strip()
        pt_expr = parse_math_expr(pt_raw, var_name)
        direction = (upper_bound or "").strip()
        if direction not in ("+", "-"):
            direction = "+-"
        if direction == "+-" and pt_expr.is_finite:
            left = _real_limit(expr, var, pt_expr, "-")
            right = _real_limit(expr, var, pt_expr, "+")
            if left != right:
                same = sp.Eq(left, right)
                if same is sp.false:
                    return ComputedStandardAnswer(
                        problemType=problem_type, exprSympy=str(expr),
                        exprLatex=rf"\lim_{{{var_name} \to {sp.latex(pt_expr)}}} {expr_latex}",
                        standardDisplay="不存在", standardLatex=r"\mathrm{DNE}",
                        structured={"limitPoint": str(pt_expr), "direction": direction,
                                    "limitSympy": "不存在", "doesNotExist": True,
                                    "leftLimit": str(left), "rightLimit": str(right),
                                    "isInfinite": False, "floatValue": None},
                        autoHints=["左右分别趋近目标点。", "比较两侧极限的数值与符号。",
                                   f"左极限为 {left}，右极限为 {right}，双侧极限不存在。"],
                        verifiedBySympy=True, complexityScore=llm_difficulty)
                if same is not sp.true:
                    raise ValueError("左右极限是否相等仍待核验。")
            lim_val = right
        else:
            lim_val = _real_limit(expr, var, pt_expr, "-" if direction == "-" else "+")
        is_inf = lim_val in (sp.oo, -sp.oo)
        float_val: Optional[float] = None
        if not is_inf:
            try:
                fv = complex(sp.N(lim_val, 12))
                if abs(fv.imag) < 1e-7 and math.isfinite(fv.real):
                    float_val = fv.real
            except Exception:
                float_val = None
        dir_tex = "" if direction == "+-" else (r"^+" if direction == "+" else r"^-")
        complexity = compute_complexity_score(problem_type, expr, lim_val, llm_difficulty)
        hints = [
            f"方向提示：先代入 {var_name} = {pt_raw} 判断是否属于 0/0、∞/∞ 等未定式。",
            "关键线索：0/0 型可优先考虑等价无穷小替换、泰勒展开或洛必达法则；∞/∞ 型看最高阶项比值。",
            f"局部推导：SymPy 精确计算该极限值为 {lim_val}。",
        ]
        return ComputedStandardAnswer(
            problemType=problem_type,
            exprSympy=str(expr),
            exprLatex=rf"\lim_{{{var_name} \to {sp.latex(pt_expr)}{dir_tex}}} \left({expr_latex}\right)",
            standardDisplay=str(lim_val),
            standardLatex=sp.latex(lim_val),
            structured={
                "limitPoint": str(pt_expr),
                "direction": direction,
                "limitSympy": str(lim_val),
                "floatValue": float_val,
                "isInfinite": is_inf,
            },
            autoHints=hints,
            verifiedBySympy=True,
            complexityScore=complexity,
        )

    # definite_integral
    if lower_bound is None or upper_bound is None:
        raise ValueError("定积分题型缺少上下限 lowerBound / upperBound")
    a = parse_math_expr(lower_bound, var_name)
    b = parse_math_expr(upper_bound, var_name)
    exact_val = sp.simplify(sp.integrate(expr, (var, a, b)))
    float_val = float(sp.N(exact_val, 12))
    antideriv = sp.integrate(expr, var)
    complexity = compute_complexity_score(problem_type, expr, antideriv, llm_difficulty)
    hints = [
        f"方向提示：先求被积函数 {expr_raw} 的一个原函数 F({var_name})，再使用牛顿-莱布尼茨公式 F(b) - F(a)。",
        f"关键线索：检查是否需要分部积分或对称性简化；原函数参考形式 F({var_name}) = {antideriv}。",
        f"局部推导：代入上限 {upper_bound} 与下限 {lower_bound} 相减，SymPy 精确验算值为 {exact_val}（≈ {float_val:.6g}）。",
    ]
    return ComputedStandardAnswer(
        problemType=problem_type,
        exprSympy=str(expr),
        exprLatex=rf"\int_{{{sp.latex(a)}}}^{{{sp.latex(b)}}} \left({expr_latex}\right)\,d{var_name}",
        standardDisplay=str(exact_val),
        standardLatex=sp.latex(exact_val),
        structured={
            "lowerBound": str(a),
            "upperBound": str(b),
            "exactSympy": str(exact_val),
            "floatValue": float_val,
            "antiderivative": str(antideriv),
        },
        autoHints=hints,
        verifiedBySympy=True,
        complexityScore=complexity,
    )


def _symbolic_or_numeric_equal(expr_a: sp.Expr, expr_b: sp.Expr, var: sp.Symbol, tol: float = 1e-5) -> bool:
    try:
        diff = sp.simplify(expr_a - expr_b)
        if diff == 0:
            return True
    except Exception:
        pass

    # Fallback numeric equivalence check on 6 safe interior test points
    test_points = [0.23, 0.67, 1.13, 1.57, 2.11, -0.41]
    valid_hits = 0
    for pt in test_points:
        try:
            va = complex(sp.N(expr_a.subs(var, pt)))
            vb = complex(sp.N(expr_b.subs(var, pt)))
            if not (math.isfinite(va.real) and math.isfinite(vb.real)):
                continue
            if abs(va.imag) > 1e-6 or abs(vb.imag) > 1e-6:
                continue
            valid_hits += 1
            scale = max(1.0, abs(vb.real))
            if abs(va.real - vb.real) > tol * scale:
                return False
        except Exception:
            continue
    return valid_hits >= 3


def _parse_point_set(raw: str, var_name: str = "x") -> list[float]:
    s = raw.strip()
    if s.lower() in NONE_KEYWORDS:
        return []
    # Extract "(x, y)" coordinate pairs -> take x-coordinates first if formatted as pairs
    pair_matches = re.findall(r"\(\s*([^,()]+?)\s*,\s*[^,()]+?\s*\)", s)
    tokens = pair_matches if pair_matches else re.split(r"[,，;；\s]+", s)

    vals: list[float] = []
    for tok in tokens:
        tok = tok.strip()
        if not tok:
            continue
        tok = re.sub(r"^[a-zA-Z]\d?\s*=\s*", "", tok)
        if not tok:
            continue
        expr = parse_math_expr(tok, var_name)
        fv = float(sp.N(expr))
        if math.isfinite(fv) and all(abs(fv - existing) > 1e-4 for existing in vals):
            vals.append(fv)
    vals.sort()
    return vals


def grade_student_answer(
    standard: ComputedStandardAnswer,
    student_raw: str,
    var_name: str = "x",
) -> tuple[bool, str, str]:
    """Return (is_correct, normalized_student_str, concise_feedback)."""
    var = sp.Symbol(var_name, real=True)
    ptype = standard.problemType

    if ptype in ("derivative", "higher_derivative"):
        student_expr = parse_math_expr(student_raw, var_name)
        std_expr = parse_math_expr(standard.structured["derivativeSympy"], var_name)
        ok = _symbolic_or_numeric_equal(student_expr, std_expr, var)
        msg = (
            "导数表达式与 SymPy 标准解数学等价，击破成功！"
            if ok
            else "你的导数表达式在测试点处与标准导数不等价，请检查求导法则、求导阶数、正负号或内层导数。"
        )
        return ok, str(student_expr), msg

    if ptype == "indefinite_integral":
        # Strip trailing "+ C" / "+ c" if student wrote integration constant; differentiation kills C automatically too!
        cleaned_raw = re.sub(r"[+\-]\s*[cC]\s*$", "", student_raw.strip()) or student_raw.strip()
        student_expr = parse_math_expr(cleaned_raw, var_name)
        integrand = parse_math_expr(standard.structured["integrandSympy"], var_name)
        student_deriv = sp.diff(student_expr, var)
        ok = _symbolic_or_numeric_equal(student_deriv, integrand, var)
        msg = (
            "对你的原函数求导恰好还原被积函数，不定积分验证完全正确！"
            if ok
            else "对你的答案求导后未能还原回被积函数，请检查换元系数、正负号或分部积分展开。"
        )
        if ok and cleaned_raw != student_raw.strip():
            msg = "求导验证通过，已写出积分常数。"
        elif ok:
            msg = "原函数求导验证通过。写完整的不定积分时还应加上任意常数 C。"
        return ok, str(student_expr), msg

    if ptype == "limit":
        s_clean = student_raw.strip().lower()
        says_dne = s_clean in {"无", "无极限", "不存在", "极限不存在", "不存在极限", "dne", "none"}
        if standard.structured.get("doesNotExist"):
            if not says_dne and s_clean not in {"∞", "+∞", "-∞", "正无穷", "负无穷"}:
                parse_math_expr(student_raw, var_name)
            return says_dne, s_clean, ("判断正确，左右极限不同。" if says_dne else "请分别从左、右趋近并比较两侧极限。")
        if says_dne:
            return False, s_clean, "此题有确定的极限，请核对趋近方向。"
        if s_clean in ("∞", "+∞", "+oo", "oo", "inf", "+inf", "正无穷"):
            student_expr: sp.Expr = sp.oo
        elif s_clean in ("-∞", "-oo", "-inf", "负无穷"):
            student_expr = -sp.oo
        else:
            student_expr = parse_math_expr(student_raw, var_name)
        std_expr = parse_math_expr(standard.structured["limitSympy"], var_name)
        ok = False
        if standard.structured.get("isInfinite"):
            ok = student_expr == std_expr
        else:
            try:
                if sp.simplify(student_expr - std_expr) == 0:
                    ok = True
                elif standard.structured.get("floatValue") is not None:
                    stu_float = float(sp.N(student_expr))
                    std_float = float(standard.structured["floatValue"])
                    scale = max(1.0, abs(std_float))
                    ok = abs(stu_float - std_float) <= 1e-4 * scale
            except Exception:
                ok = False
        msg = (
            "极限值与 SymPy 精确验算一致，洞穿无穷迷雾！"
            if ok
            else "极限结果与标准值存在偏差，请核对未定式类型、等价无穷小系数或洛必达法则步骤。"
        )
        return ok, str(student_expr), msg

    if ptype == "definite_integral":
        student_expr = parse_math_expr(student_raw, var_name)
        std_expr = parse_math_expr(standard.structured["exactSympy"], var_name)
        std_float = float(standard.structured["floatValue"])
        ok = False
        try:
            if sp.simplify(student_expr - std_expr) == 0:
                ok = True
            else:
                stu_float = float(sp.N(student_expr))
                scale = max(1.0, abs(std_float))
                ok = abs(stu_float - std_float) <= 1e-4 * scale
        except Exception:
            ok = False
        msg = (
            "定积分结果与 SymPy 验算值一致，破阵成功！"
            if ok
            else "积分结果与验算值存在偏差，请核对原函数求取、上下限代入顺序及正负号。"
        )
        return ok, str(student_expr), msg

    if ptype in ("extrema", "inflection"):
        student_pts = _parse_point_set(student_raw, var_name)
        key = "extremaPoints" if ptype == "extrema" else "inflectionPoints"
        std_pts = sorted(float(item["xFloat"]) for item in standard.structured[key])
        ok = len(student_pts) == len(std_pts) and all(
            abs(a - b) <= 1e-3 for a, b in zip(student_pts, std_pts)
        )
        norm_str = "无" if not student_pts else ", ".join(f"{v:g}" for v in student_pts)
        if ok:
            msg = "关键点判定完全准确，成功识破黑棋陷阱！"
        elif not std_pts and student_pts:
            msg = "提示：这道题属于经典陷阱——请再次确认候选点两侧是否真的发生符号变化！"
        elif len(student_pts) < len(std_pts):
            msg = f"数量不匹配：你给出了 {len(student_pts)} 个点，但满足条件的点不止这些，请检查是否漏解。"
        else:
            msg = "坐标值或个数与验算结果不符，请复核求导方程的解及二阶导变号条件。"
        return ok, norm_str, msg

    raise ValueError(f"不支持的题型: {ptype}")


def compute_tangent_calibration(expr_raw: str, var_name: str = "x") -> Optional[dict[str, Any]]:
    """Build Change Tower tangent-calibrator geometry for derivative problems."""
    try:
        var = sp.Symbol(var_name, real=True)
        expr = parse_math_expr(expr_raw, var_name)
        f1 = sp.diff(expr, var)
        # Pick a clean finite sample point x0 with non-degenerate slope
        x0_val: Optional[float] = None
        y0_val: Optional[float] = None
        slope_val: Optional[float] = None
        for cand in (1.0, 0.5, 1.5, 2.0, -1.0, 0.25):
            try:
                yv = complex(sp.N(expr.subs(var, cand)))
                mv = complex(sp.N(f1.subs(var, cand)))
                if (
                    abs(yv.imag) < 1e-7
                    and abs(mv.imag) < 1e-7
                    and math.isfinite(yv.real)
                    and math.isfinite(mv.real)
                    and abs(yv.real) < 60
                    and abs(mv.real) < 40
                ):
                    x0_val = cand
                    y0_val = round(yv.real, 4)
                    slope_val = round(mv.real, 4)
                    break
            except Exception:
                continue

        if x0_val is None or y0_val is None or slope_val is None:
            return None

        x_min, x_max = x0_val - 1.6, x0_val + 1.6
        pts: list[list[float]] = []
        steps = 40
        for i in range(steps + 1):
            xi = x_min + (x_max - x_min) * (i / steps)
            try:
                yi = complex(sp.N(expr.subs(var, xi)))
                if abs(yi.imag) < 1e-6 and math.isfinite(yi.real) and abs(yi.real) < 80:
                    pts.append([round(xi, 4), round(yi.real, 4)])
            except Exception:
                continue

        if len(pts) < 12:
            return None

        return {
            "x0": x0_val,
            "y0": y0_val,
            "trueSlope": slope_val,
            "xMin": round(x_min, 3),
            "xMax": round(x_max, 3),
            "curvePoints": pts,
        }
    except Exception:
        return None


def evaluate_student_tangent(
    tangent_data: dict[str, Any],
    student_raw: str,
    var_name: str = "x",
) -> Optional[dict[str, Any]]:
    """Evaluate student's derivative expression g(x) at x0 to draw real candidate tangent."""
    try:
        var = sp.Symbol(var_name, real=True)
        g = parse_math_expr(student_raw, var_name)
        x0 = float(tangent_data["x0"])
        y0 = float(tangent_data["y0"])
        true_slope = float(tangent_data["trueSlope"])
        val = complex(sp.N(g.subs(var, x0)))
        if abs(val.imag) > 1e-6 or not math.isfinite(val.real):
            return None
        stu_slope = round(val.real, 4)
        aligned = abs(stu_slope - true_slope) <= max(1e-3, 0.01 * max(1.0, abs(true_slope)))
        return {
            "x0": x0,
            "y0": y0,
            "studentSlope": stu_slope,
            "trueSlope": true_slope,
            "aligned": aligned,
            "deltaAngleDeg": round(
                abs(math.degrees(math.atan(stu_slope) - math.atan(true_slope))),
                1,
            ),
        }
    except Exception:
        return None


def classify_combat_outcome(
    standard: ComputedStandardAnswer,
    student_raw: str,
    var_name: str,
    is_correct: bool,
    wrong_attempts_before: int,
    tangent_preview: Optional[dict[str, Any]] = None,
) -> str:
    """Map exact mathematical grading result to 1 of 4 submit combat choreographies."""
    if is_correct:
        return "parry_riposte" if wrong_attempts_before > 0 else "perfect_strike"

    ptype = standard.problemType
    # Check if student's wrong answer is mathematically "close" -> near_miss_blocked (CLANG!)
    try:
        if ptype == "derivative":
            if tangent_preview is not None and float(tangent_preview.get("deltaAngleDeg", 999)) <= 28.0:
                return "near_miss_blocked"
            # Check if sign-only or small constant factor mismatch at x=1
            var = sp.Symbol(var_name, real=True)
            stu = parse_math_expr(student_raw, var_name)
            std = parse_math_expr(standard.structured["derivativeSympy"], var_name)
            v_stu = float(sp.N(stu.subs(var, 1.1)))
            v_std = float(sp.N(std.subs(var, 1.1)))
            if math.isfinite(v_stu) and math.isfinite(v_std) and abs(v_std) > 1e-5:
                rel = abs(v_stu - v_std) / abs(v_std)
                if rel <= 0.35 or abs(v_stu + v_std) / abs(v_std) <= 0.08:
                    return "near_miss_blocked"

        elif ptype == "higher_derivative":
            var = sp.Symbol(var_name, real=True)
            stu = parse_math_expr(student_raw, var_name)
            std = parse_math_expr(standard.structured["derivativeSympy"], var_name)
            v_stu = float(sp.N(stu.subs(var, 1.1)))
            v_std = float(sp.N(std.subs(var, 1.1)))
            if math.isfinite(v_stu) and math.isfinite(v_std) and abs(v_std) > 1e-5:
                if abs(v_stu - v_std) / abs(v_std) <= 0.35 or abs(v_stu + v_std) / abs(v_std) <= 0.08:
                    return "near_miss_blocked"

        elif ptype == "indefinite_integral":
            var = sp.Symbol(var_name, real=True)
            cleaned_raw = re.sub(r"[+\-]\s*[cC]\s*$", "", student_raw.strip()) or student_raw.strip()
            stu = parse_math_expr(cleaned_raw, var_name)
            integrand = parse_math_expr(standard.structured["integrandSympy"], var_name)
            v_stu = float(sp.N(sp.diff(stu, var).subs(var, 1.1)))
            v_std = float(sp.N(integrand.subs(var, 1.1)))
            if math.isfinite(v_stu) and math.isfinite(v_std) and abs(v_std) > 1e-5:
                if abs(v_stu - v_std) / abs(v_std) <= 0.35 or abs(v_stu + v_std) / abs(v_std) <= 0.08:
                    return "near_miss_blocked"

        elif ptype == "limit":
            stu = parse_math_expr(student_raw, var_name)
            if standard.structured.get("floatValue") is not None:
                v_stu = float(sp.N(stu))
                v_std = float(standard.structured["floatValue"])
                if math.isfinite(v_stu) and abs(v_std) > 1e-5:
                    if abs(v_stu - v_std) / abs(v_std) <= 0.35 or abs(v_stu + v_std) / abs(v_std) <= 0.08:
                        return "near_miss_blocked"

        elif ptype == "definite_integral":
            stu = parse_math_expr(student_raw, var_name)
            v_stu = float(sp.N(stu))
            v_std = float(standard.structured["floatValue"])
            if math.isfinite(v_stu):
                # Close value OR opposite-sign mistake (classic bounds reversed!)
                if abs(v_std) > 1e-5 and (
                    abs(v_stu - v_std) / abs(v_std) <= 0.35
                    or abs(v_stu + v_std) / abs(v_std) <= 0.08
                ):
                    return "near_miss_blocked"

        elif ptype in ("extrema", "inflection"):
            key = "extremaPoints" if ptype == "extrema" else "inflectionPoints"
            std_pts = [float(item["xFloat"]) for item in standard.structured[key]]
            stu_pts = _parse_point_set(student_raw, var_name)
            # Partial match (found at least 1 valid point, e.g. missed the second root)
            if std_pts and stu_pts:
                matched = sum(1 for sp_x in std_pts if any(abs(sp_x - st_x) <= 0.05 for st_x in stu_pts))
                if matched >= 1:
                    return "near_miss_blocked"
    except Exception:
        pass

    return "trap_punish"


def diagnose_mistake_offline(
    standard: ComputedStandardAnswer,
    student_raw: str,
    var_name: str = "x",
    tangent_preview: Optional[dict[str, Any]] = None,
) -> Optional[str]:
    """Deterministic SymPy-grounded offline mistake diagnosis (zero LLM hallucination)."""
    ptype = standard.problemType
    var = sp.Symbol(var_name, real=True)
    try:
        if ptype == "derivative":
            stu = parse_math_expr(student_raw, var_name)
            std = parse_math_expr(standard.structured["derivativeSympy"], var_name)
            orig = parse_math_expr(standard.exprSympy, var_name)

            # 1. Exact opposite sign
            if _symbolic_or_numeric_equal(stu, -std, var):
                return "符号完全相反：你的结果恰好等于标准导数的相反数，请核对减号或三角函数求导（如 cos(x)' = -sin(x)）的正负号。"

            # 2. Check ratio std / stu to detect missing chain-rule inner derivative or constant factor
            try:
                ratio = sp.simplify(std / stu)
                if ratio.is_number and ratio.is_finite and ratio != 1:
                    return f"系数偏差：你的导函数与标准解恰好差了一个常数倍（倍数为 {ratio}），请检查求导时的系数或复合内层常数因子。"
                if (ratio.free_symbols and len(str(ratio)) <= 18 and orig.is_Function
                        and len(orig.args) == 1 and sp.simplify(sp.diff(orig.args[0], var) - ratio) == 0):
                    return f"疑似漏乘链式法则内层导数：标准解比你的结果多乘了一项因子（结构上相差 {ratio}），复合函数 f(g(x)) 别忘了乘以 g'(x)。"
            except Exception:
                pass

            # 3. Product-rule partial miss for u * v
            if isinstance(orig, sp.Mul):
                var_factors = [a for a in orig.args if a.free_symbols]
                if len(var_factors) >= 2:
                    u = var_factors[0]
                    v = sp.Mul(*var_factors[1:])
                    const_part = sp.Mul(*[a for a in orig.args if not a.free_symbols]) if any(not a.free_symbols for a in orig.args) else sp.Integer(1)
                    du_dv = sp.simplify(const_part * sp.diff(u, var) * sp.diff(v, var))
                    term1 = sp.simplify(const_part * sp.diff(u, var) * v)
                    term2 = sp.simplify(const_part * u * sp.diff(v, var))
                    if _symbolic_or_numeric_equal(stu, du_dv, var):
                        return "乘法法则误用：乘积求导不是 (uv)' = u'·v'，正确公式为 (uv)' = u'v + uv'。"
                    if _symbolic_or_numeric_equal(stu, term1, var) or _symbolic_or_numeric_equal(stu, term2, var):
                        return "乘法法则漏项：你只写出了 (uv)' = u'v + uv' 中的其中一项，请补全另一项求和。"

            # 4. Tangent angle insight
            if tangent_preview is not None:
                return (
                    f"切线校准偏斜 {tangent_preview['deltaAngleDeg']}°：在抽检点 x₀={tangent_preview['x0']} 处，"
                    f"你的导函数给出斜率 {tangent_preview['studentSlope']}，与曲线真实切线不贴合，建议逐项复查系数与内层导数。"
                )

        elif ptype in ("extrema", "inflection"):
            key = "extremaPoints" if ptype == "extrema" else "inflectionPoints"
            cand_key = "criticalPoints" if ptype == "extrema" else "candidatePoints"
            label = "极值点" if ptype == "extrema" else "拐点"
            deriv_label = "一阶导 f'(x)=0" if ptype == "extrema" else "二阶导 f''(x)=0"

            std_pts = sorted(float(item["xFloat"]) for item in standard.structured[key])
            cand_pts = [float(sp.N(parse_math_expr(c, var_name))) for c in standard.structured.get(cand_key, [])]
            stu_pts = _parse_point_set(student_raw, var_name)

            if not std_pts and stu_pts:
                hit_cand = any(any(abs(s - c) <= 1e-2 for c in cand_pts) for s in stu_pts)
                if hit_cand:
                    return f"经典陷阱命中：你找到的点确实满足 {deriv_label}，但该点左右两侧导数并未发生正负变号，因此它不是真正的{label}（应填 none）。"
                return f"本题并无真正{label}，请检查 {deriv_label} 的实根以及两侧变号条件。"

            if std_pts and not stu_pts:
                return f"本题存在真正的{label}，请解方程 {deriv_label} 并验证其左右是否变号。"

            matched = [s for s in stu_pts if any(abs(s - t) <= 1e-2 for t in std_pts)]
            if len(matched) == len(stu_pts) and len(stu_pts) < len(std_pts):
                return f"方向正确但漏解：你找对了 {len(matched)} 个{label}，但方程共有 {len(std_pts)} 个满足变号条件的点，请检查是否漏掉了 x=0 或另一侧实根。"
            if len(matched) == len(std_pts) and len(stu_pts) > len(std_pts):
                return f"多写了伪{label}：你已涵盖全部正确点，但多写的点未通过左右变号检验，请剔除伪点。"
            if len(stu_pts) == len(std_pts) and all(abs(a + b) <= 1e-2 for a, b in zip(sorted(stu_pts), sorted([-x for x in std_pts]))):
                return "坐标正负号解反了：你的每个结果都恰好与标准坐标互为相反数，请核对移项或因式分解符号。"

        elif ptype == "higher_derivative":
            stu = parse_math_expr(student_raw, var_name)
            prev_raw = standard.structured.get("prevDerivativeSympy")
            if prev_raw:
                prev_expr = parse_math_expr(prev_raw, var_name)
                if _symbolic_or_numeric_equal(stu, prev_expr, var):
                    order = standard.structured.get("order", 2)
                    return f"少求了一阶：你给出的恰好是 {order - 1} 阶导数，本题要求 {order} 阶导数，别忘了再求一次导！"
            std = parse_math_expr(standard.structured["derivativeSympy"], var_name)
            if _symbolic_or_numeric_equal(stu, -std, var):
                return "符号完全相反：你的结果恰好是标准高阶导数的相反数，请检查每一阶求导后的负号。"

        elif ptype == "indefinite_integral":
            cleaned_raw = re.sub(r"[+\-]\s*[cC]\s*$", "", student_raw.strip()) or student_raw.strip()
            stu = parse_math_expr(cleaned_raw, var_name)
            integrand = parse_math_expr(standard.structured["integrandSympy"], var_name)
            stu_d = sp.diff(stu, var)
            if _symbolic_or_numeric_equal(stu_d, -integrand, var):
                return "符号完全相反：对你的答案求导得到的是被积函数的相反数，请检查三角/分部积分负号。"
            try:
                ratio = sp.simplify(integrand / stu_d)
                if ratio.is_number and ratio.is_finite and ratio != 1:
                    return f"系数偏差：你的答案求导后与被积函数恰好相差常数倍 {ratio}，疑似换元凑微分漏了倒数系数！"
            except Exception:
                pass

        elif ptype == "limit":
            stu = parse_math_expr(student_raw, var_name)
            if standard.structured.get("floatValue") is not None:
                v_stu = float(sp.N(stu))
                v_std = float(standard.structured["floatValue"])
                if math.isfinite(v_stu) and abs(v_std) > 1e-5:
                    if abs(v_stu + v_std) / abs(v_std) <= 0.05:
                        return "符号完全相反：你的极限值恰好是标准答案的相反数，请核对分子减法顺序或泰勒展开符号。"
                    if abs(v_stu - v_std) / abs(v_std) <= 0.35:
                        return "数值很接近标准极限，疑似等价无穷小系数或阶乘常数（如 1/2!、1/3!）出现了小误差。"

        elif ptype == "definite_integral":
            stu = parse_math_expr(student_raw, var_name)
            v_stu = float(sp.N(stu))
            v_std = float(standard.structured["floatValue"])
            if math.isfinite(v_stu):
                if abs(v_std) < 1e-6 and v_stu > 0.1:
                    return "正负面积抵消陷阱：定积分是带符号的代数和，函数图像在 x 轴下方围成的贡献为负值，不能全部按正面积累加！"
                if abs(v_std) > 1e-5 and abs(v_stu + v_std) / abs(v_std) <= 0.05:
                    return "符号完全相反：你的结果恰好是标准积分值的相反数，疑似牛顿-莱布尼茨公式 F(b)-F(a) 代反了上下限，或原函数漏了负号。"
                if abs(v_std) > 1e-5 and abs(v_stu - v_std) / abs(v_std) <= 0.35:
                    return "数值非常接近标准解，大概率是上下限代入或分部积分第二项的常数系数出现了小误差，建议复核最后两步算术。"
    except Exception:
        return None
    return None
