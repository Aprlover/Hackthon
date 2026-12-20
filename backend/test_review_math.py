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


if __name__ == "__main__":
    main()
