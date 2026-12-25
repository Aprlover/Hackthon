"""Focused regression tests for the classroom review. No network or production DB."""
import sys
from pathlib import Path
from unittest import TestCase, main
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend import adaptive_practice, vision_service
from backend.math_engine import compute_standard_answer as standard, grade_student_answer as grade
from backend.schemas import AdaptivePractice, ExtractedProblemInput, StartBattleRequest


def _sample_prob(expr: str, problem_type: str = "derivative") -> ExtractedProblemInput:
    return ExtractedProblemInput(
        tempId="t",
        problemType=problem_type,  # type: ignore[arg-type]
        stem=f"求导：{expr}",
        exprSympy=expr,
        variable="x",
        llmDifficultyEstimate=1,
    )


class ReviewTests(TestCase):
    def test_extrema(self):
        for expr, answer in [("x**2", "0"), ("x**3", "none"), ("x**4", "0"), ("x**6", "0"),
                             ("-(x-2)**8", "2"), ("x**6/100000000", "0")]:
            with self.subTest(expr=expr):
                result = standard("extrema", expr)
                self.assertTrue(grade(result, answer)[0])
                self.assertFalse(grade(result, "0" if answer == "none" else "none")[0])

    def test_inflections(self):
        for expr, answer in [("x**3", "0"), ("x**4", "none"), ("x**5", "0"),
                             ("x**7", "0"), ("(x+3)**9", "-3"), ("x**4-6*x**2", "-1,1")]:
            with self.subTest(expr=expr):
                result = standard("inflection", expr)
                self.assertTrue(grade(result, answer)[0])
                self.assertFalse(grade(result, "0" if answer == "none" else "none")[0])

    def test_limits(self):
        for expr, direction, answer in [("1/x", None, "不存在"), ("1/x", "+", "+oo"),
                                         ("1/x", "-", "-oo"), ("sin(x)/x", None, "1"),
                                         ("1/x**2", None, "∞")]:
            with self.subTest(expr=expr, direction=direction):
                result = standard("limit", expr, lower_bound="0", upper_bound=direction)
                self.assertNotIn("zoo", result.standardDisplay)
                self.assertTrue(grade(result, answer)[0])
                self.assertFalse(grade(result, "0")[0])
        with self.assertRaises(ValueError):
            standard("limit", "sin(1/x)", lower_bound="0")

    def test_feedback(self):
        result = standard("derivative", "sin(x**2)")
        self.assertFalse(grade(result, "cos(x**2)")[0])
        self.assertTrue(grade(result, "cos(x*x)*x*2")[0])
        with self.assertRaises(ValueError):
            grade(result, "(")
        self.assertIn("常数", grade(standard("indefinite_integral", "2*x"), "x**2")[2])

    def test_adaptive_practice_bounded_choices(self):
        base = [_sample_prob("sin(2*x)"), _sample_prob("exp(x**2+2)"), _sample_prob("log(2*x**2+1)")]
        alts = [_sample_prob("cos(2*x+1)"), _sample_prob("sin(2*x**2)"), _sample_prob("exp(sin(2*x))")]
        req = StartBattleRequest(
            title="链式法则 · 三步变式",
            sourceType="goal_adventure",
            mode="practice",
            problems=base,
            adaptive=AdaptivePractice(focus="chain", misses=2, clean=1, alternatives=alts),
        )
        # Valid bounded model selection
        with patch.object(vision_service, "VISION_API_KEY", "test-key"), patch.object(
            vision_service, "generate_classroom_json",
            return_value={"choices": [0, 1, 1], "coach": "先圈出内层函数再逐层求导"},
        ):
            picked, coach = adaptive_practice.choose(req)
            self.assertEqual([p.exprSympy for p in picked], ["sin(2*x)", "sin(2*x**2)", "exp(sin(2*x))"])
            self.assertEqual(coach, "先圈出内层函数再逐层求导")

        # Rejects out-of-range / boolean / bad JSON and falls back cleanly
        for bad in ({"choices": [0, 2, 1], "coach": "ok"}, {"choices": [True, 0, 1], "coach": "ok"}, {"choices": [0, 0, 1], "coach": ""}):
            with patch.object(vision_service, "VISION_API_KEY", "test-key"), patch.object(
                vision_service, "generate_classroom_json", return_value=bad
            ):
                picked, coach = adaptive_practice.choose(req)
                self.assertEqual(picked, base)
                self.assertIsNone(coach)

        # Rejects mismatched problemType without even calling the model
        bad_req = req.model_copy(update={
            "adaptive": AdaptivePractice(
                focus="chain", misses=1, clean=0,
                alternatives=[_sample_prob("sin(2*x)", "limit"), alts[1], alts[2]],
            )
        })
        with patch.object(vision_service, "VISION_API_KEY", "test-key"), patch.object(
            vision_service, "generate_classroom_json", side_effect=AssertionError("should not call model")
        ):
            picked, coach = adaptive_practice.choose(bad_req)
            self.assertEqual(picked, base)
            self.assertIsNone(coach)

        # Graceful fallback on ModelUnavailable
        with patch.object(vision_service, "VISION_API_KEY", "test-key"), patch.object(
            vision_service, "generate_classroom_json", side_effect=vision_service.ModelUnavailable("offline")
        ):
            picked, coach = adaptive_practice.choose(req)
            self.assertEqual(picked, base)
            self.assertIsNone(coach)

    def test_solve_math_image_all_types_and_hybrid_sympy(self):
        import json
        from fastapi.testclient import TestClient
        from backend import main as backend_main

        mock_vlm_payload = {
            "problems": [
                {
                    "id": "p-proof",
                    "category": "证明题 · 不等式",
                    "stem": "证明当 x > 0 时 ln(1+x) > x/(1+x)",
                    "stemLatex": "$\\ln(1+x) > \\frac{x}{1+x}$",
                    "keyConcept": "拉格朗日中值定理",
                    "steps": [
                        {"stepTitle": "应用拉格朗日中值定理", "reasoning": "存在 ξ ∈ (0, x)", "formulaLatex": "$$\\frac{x}{1+\\xi} > \\frac{x}{1+x}$$"}
                    ],
                    "finalAnswer": "命题得证",
                    "finalAnswerLatex": "",
                    "pitfallWarning": "注意 x > 0 保证严格不等",
                    "sympyCheck": None,
                },
                {
                    "id": "p-calc",
                    "category": "微积分 · 导数",
                    "stem": "求 y = sin(x^2) 的导数",
                    "stemLatex": "y = \\sin(x^2)",
                    "keyConcept": "链式法则",
                    "steps": [
                        {"stepTitle": "链式求导", "reasoning": "外层求导乘以内层导数 2x", "formulaLatex": "y' = 2x\\cos(x^2)"}
                    ],
                    "finalAnswer": "故意写错的AI答案 cos(x^2)",
                    "finalAnswerLatex": "\\cos(x^2)",
                    "pitfallWarning": "别漏乘内层导数 2x",
                    "sympyCheck": {
                        "problemType": "derivative",
                        "exprSympy": "sin(x**2)",
                        "variable": "x",
                        "lowerBound": None,
                        "upperBound": None,
                    },
                },
            ]
        }

        client = TestClient(backend_main.app)
        # 1) Must reject unconfirmed privacy mask
        bad_resp = client.post(
            "/api/vision/solve-math-image",
            json={"imageBase64": "data:image/jpeg;base64," + "A" * 40, "privacyMaskedConfirmed": False},
        )
        self.assertEqual(bad_resp.status_code, 400)

        # 2) Hybrid solve: proof stays AI-marked with stripped LaTeX delimiters; calculus gets SymPy-verified truth!
        with patch.object(vision_service, "VISION_API_KEY", "test-key"), patch.object(
            vision_service, "_call_chat_completion", return_value=json.dumps(mock_vlm_payload, ensure_ascii=False)
        ):
            ok_resp = client.post(
                "/api/vision/solve-math-image",
                json={"imageBase64": "data:image/jpeg;base64," + "A" * 40, "privacyMaskedConfirmed": True},
            )
            self.assertEqual(ok_resp.status_code, 200, ok_resp.text)
            body = ok_resp.json()
            self.assertEqual(len(body["problems"]), 2)
            proof, calc = body["problems"]
            self.assertFalse(proof["sympyVerified"])
            self.assertFalse(proof["canEnterBattle"])
            self.assertFalse(proof["stemLatex"].startswith("$"))
            self.assertFalse(proof["steps"][0]["formulaLatex"].startswith("$"))
            # Calculus item MUST override wrong AI answer with SymPy verified true derivative!
            self.assertTrue(calc["sympyVerified"])
            self.assertTrue(calc["canEnterBattle"])
            self.assertIsNotNone(calc["battleCandidate"])
            self.assertIn("2*x*cos(x**2)", calc["finalAnswer"].replace(" ", ""))

    def test_solve_math_json_latex_repair_key_drift_and_empty_step_retry(self):
        import json
        from unittest.mock import patch
        from backend import vision_service

        # 1) Single-backslash JSON LaTeX (\alpha, \int, \tan, \beta, \frac, \right, \neq) must parse cleanly without corrupting control chars!
        raw_single_bs = (
            '{"problems":[{"id":"s1","category":"微积分·证明",'
            '"stem":"设 $\\alpha = \\int_0^{x^2} \\tan\\sqrt{t}\\,dt$，且 $x \\neq 0$。\\n第二行",'
            '"stemLatex":"\\frac{\\alpha}{\\beta} + \\tan\\left(x\\right)",'
            '"keyConcept":"洛必达法则",'
            '"solutionSteps":['
            '{"title":"转化极限","explanation":"计算 $\\lim_{x\\to 0^+}\\frac{\\alpha}{\\beta}$","formula":"\\lim_{x\\to 0^+}\\frac{\\alpha}{\\beta}"},'
            '{"stepTitle":"纯公式化简","formulaLatex":"= \\lim_{x\\to 0^+} 4x = 0"}'
            '],'
            '"finalAnswer":"结论成立：$\\alpha = o(\\beta)$。","finalAnswerLatex":"\\alpha = o(\\beta)"}]}'
        )
        # Convert Python escaped \\ inside JSON literal to raw single \ to simulate unescaped VLM JSON
        unescaped_vlm = raw_single_bs.replace("\\\\", "\\")
        parsed = vision_service._parse_llm_json(unescaped_vlm)
        p0 = parsed["problems"][0]
        self.assertIn(r"\alpha", p0["stem"])
        self.assertIn(r"\tan", p0["stem"])
        self.assertIn(r"\neq", p0["stem"])
        self.assertIn("\n第二行", p0["stem"])
        self.assertIn(r"\frac{\alpha}{\beta}", p0["stemLatex"])
        self.assertIn(r"\right)", p0["stemLatex"])
        self.assertNotIn("\x0c", p0["stemLatex"])
        self.assertNotIn("\x08", p0["stemLatex"])
        self.assertNotIn("\x09", p0["stemLatex"])
        # Leading control char (\x0crac) must be repaired BEFORE .strip()
        self.assertEqual(vision_service._clip_str("\x0crac{\x08eta}{\x09an x}", 100), r"\frac{\beta}{\tan x}")

        # 2) Key-drift (`solutionSteps`, `title`, `explanation`, `formula`, formula-only step) MUST be preserved!
        steps = vision_service._extract_solved_steps(p0)
        self.assertEqual(len(steps), 2)
        self.assertEqual(steps[0].stepTitle, "转化极限")
        self.assertIn(r"\frac{\alpha}{\beta}", steps[0].formulaLatex)
        self.assertEqual(steps[1].stepTitle, "纯公式化简")
        self.assertIn("4x = 0", steps[1].formulaLatex)

        # 3) Empty/hollow steps on primary model MUST automatically trigger repair retry!
        bad_primary = json.dumps(
            {
                "problems": [
                    {
                        "id": "s1",
                        "category": "微积分·无穷小比较",
                        "stem": "试证：当 $x \\to 0^+$ 时，$\\alpha = o(\\beta)$。",
                        "stemLatex": "\\alpha = o(\\beta)",
                        "keyConcept": "变限积分求导结合洛必达法则",
                        "steps": [],
                        "finalAnswer": "证明见解析步骤，结论成立：$\\alpha = o(\\beta)$。",
                        "finalAnswerLatex": "\\alpha = o(\\beta)",
                    }
                ]
            },
            ensure_ascii=False,
        )
        good_retry = json.dumps(
            {
                "problems": [
                    {
                        "id": "s1",
                        "category": "微积分·无穷小比较",
                        "stem": "试证：当 $x \\to 0^+$ 时，$\\alpha = o(\\beta)$。",
                        "stemLatex": "\\alpha = o(\\beta)",
                        "keyConcept": "变限积分求导结合洛必达法则",
                        "steps": [
                            {
                                "stepTitle": "转化为比值极限",
                                "reasoning": "只需证明 $\\lim_{x \\to 0^+} \\frac{\\alpha}{\\beta} = 0$。",
                                "formulaLatex": "\\lim_{x \\to 0^+} \\frac{\\alpha}{\\beta}",
                            },
                            {
                                "stepTitle": "洛必达法则与等价代换",
                                "reasoning": "上下分别求导并代换等价无穷小得 $4x \\to 0$。",
                                "formulaLatex": "\\lim_{x \\to 0^+} \\frac{2x\\tan x}{\\frac{1}{2\\sqrt{x}}\\sin(x^{3/2})} = 0",
                            },
                        ],
                        "finalAnswer": "因为比值极限为 $0$，故 $\\alpha = o(\\beta)$ 证毕。",
                        "finalAnswerLatex": "\\alpha = o(\\beta)",
                    }
                ]
            },
            ensure_ascii=False,
        )

        with patch.object(vision_service, "VISION_API_KEY", "test-key"), patch.object(
            vision_service, "_call_chat_completion", side_effect=[bad_primary, good_retry]
        ) as mock_call:
            res = vision_service.solve_math_from_image("data:image/jpeg;base64," + "A" * 40)
            self.assertEqual(mock_call.call_count, 2)
            self.assertEqual(len(res.problems), 1)
            self.assertEqual(len(res.problems[0].steps), 2)
            self.assertNotEqual(res.problems[0].steps[0].stepTitle, "核心推导")
            # Prose fields must NEVER leak raw $...$ or LaTeX backslash commands to old APKs
            self.assertNotIn("$", res.problems[0].stem)
            self.assertNotIn("\\", res.problems[0].stem)
            self.assertNotIn("$", res.problems[0].steps[0].reasoning)
            self.assertNotIn("\\", res.problems[0].steps[0].reasoning)
            # Pure formula fields still preserve standard KaTeX LaTeX
            self.assertIn(r"\lim_{x \to 0^+}", res.problems[0].steps[0].formulaLatex)

        # 4) Real screenshot prose examples must humanize cleanly with zero $ or \ leaks
        s1 = vision_service._humanize_math_prose(
            r"根据连续函数在闭区间 $[a, b]$ 上的平均值公式 $\bar{y} = \frac{1}{b-a}\int_a^b f(x)dx$，代入已知条件 $a=0, b=2, f(x)=\sqrt{4-x^2}$。"
        )
        s2 = vision_service._humanize_math_prose(
            r"观察被积函数 $y=\sqrt{4-x^2}$，即 $x^2+y^2=4 (y\ge 0)$，表示半径 $R=2$ 的上半圆。积分区间 $[0,2]$ 对应第一象限的 $\frac{1}{4}$ 圆面积。也可使用令 $x=2\sin t$ 进行三角换元计算。"
        )
        for rendered in (s1, s2):
            self.assertNotIn("$", rendered)
            self.assertNotIn("\\", rendered)
        self.assertIn("1/(b-a)", s1)
        self.assertIn("√(4-x²)", s1)
        self.assertIn("y ≥ 0", s2)
        self.assertIn("1/4", s2)
        self.assertIn("2sin t", s2.replace("2 sin t", "2sin t"))


if __name__ == "__main__":
    main()
