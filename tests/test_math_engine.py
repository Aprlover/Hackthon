from __future__ import annotations

import json
import sys
from pathlib import Path

from http_server import GameClient, running_game

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.config import CONTENT_DIR  # noqa: E402
import backend.database as db_mod  # noqa: E402
from backend.main import app  # noqa: E402
from backend.math_engine import (  # noqa: E402
    classify_combat_outcome,
    compute_standard_answer,
    compute_tangent_calibration,
    diagnose_mistake_offline,
    evaluate_student_tangent,
    grade_student_answer,
)


def test_offline_mistake_diagnosis_and_combat_outcomes() -> None:
    # Chain rule missing inner factor 2x
    d = compute_standard_answer("derivative", "sin(x**2)")
    t_data = compute_tangent_calibration("sin(x**2)")
    assert t_data is not None
    t_bad = evaluate_student_tangent(t_data, "cos(x**2)")
    hint_chain = diagnose_mistake_offline(d, "cos(x**2)", "x", t_bad)
    assert hint_chain is not None and ("链式" in hint_chain or "切线" in hint_chain)

    # Opposite sign derivative -> near_miss_blocked & sign diagnosis
    hint_sign = diagnose_mistake_offline(d, "-2*x*cos(x**2)", "x")
    assert hint_sign is not None and "符号" in hint_sign
    assert classify_combat_outcome(d, "-2*x*cos(x**2)", "x", False, 0) == "near_miss_blocked"
    assert classify_combat_outcome(d, "2*x*cos(x**2)", "x", True, 0) == "perfect_strike"
    assert classify_combat_outcome(d, "2*x*cos(x**2)", "x", True, 1) == "parry_riposte"

    # Extrema trap x^3: student enters 0
    e_trap = compute_standard_answer("extrema", "x**3")
    hint_trap = diagnose_mistake_offline(e_trap, "0", "x")
    assert hint_trap is not None and "陷阱" in hint_trap

    # Integral negative-area trap sin(x) on [0, 2pi]: student enters 4
    ig_zero = compute_standard_answer("definite_integral", "sin(x)", lower_bound="0", upper_bound="2*pi")
    hint_neg = diagnose_mistake_offline(ig_zero, "4", "x")
    assert hint_neg is not None and "负" in hint_neg

    # Integral reversed bounds: student enters -pi instead of pi
    ig_pi = compute_standard_answer("definite_integral", "x * sin(x)", lower_bound="0", upper_bound="pi")
    hint_rev = diagnose_mistake_offline(ig_pi, "-pi", "x")
    assert hint_rev is not None and "相反" in hint_rev


def test_sympy_four_problem_types_and_traps() -> None:
    # 1. Derivative + mathematical equivalence (different order / implicit multiplication)
    d = compute_standard_answer("derivative", "sin(x**2)")
    ok, _, _ = grade_student_answer(d, "2x*cos(x^2)")
    assert ok, "Expected 2x*cos(x^2) to match diff(sin(x**2))"
    ok2, _, _ = grade_student_answer(d, "cos(x**2) * (2*x)")
    assert ok2
    bad, _, _ = grade_student_answer(d, "cos(x**2)")
    assert not bad, "Missing chain-rule factor 2x must fail"

    # 2. Extrema: classic cubic x^3 - 3x^2 + 2 has extrema at x=0 (max) and x=2 (min)
    e1 = compute_standard_answer("extrema", "x**3 - 3*x**2 + 2")
    ok_e1, _, _ = grade_student_answer(e1, "x=2, x=0")
    assert ok_e1
    bad_e1, _, _ = grade_student_answer(e1, "0")
    assert not bad_e1

    # Extrema trap: y = x^3 has f'(0)=0 but NO extrema
    e_trap = compute_standard_answer("extrema", "x**3")
    assert len(e_trap.structured["extremaPoints"]) == 0
    ok_none, _, _ = grade_student_answer(e_trap, "无极值")
    assert ok_none
    bad_trap, _, _ = grade_student_answer(e_trap, "0")
    assert not bad_trap

    # 3. Inflection: y = x^4 - 6x^2 -> inflection at -1 and 1
    inf1 = compute_standard_answer("inflection", "x**4 - 6*x**2")
    ok_inf1, _, _ = grade_student_answer(inf1, "-1, 1")
    assert ok_inf1

    # Inflection trap: y = x^4 has f''(0)=0 but NO sign change -> NO inflection point
    inf_trap = compute_standard_answer("inflection", "x**4")
    assert len(inf_trap.structured["inflectionPoints"]) == 0
    ok_inf_none, _, _ = grade_student_answer(inf_trap, "none")
    assert ok_inf_none

    # 4. Definite integral: exact symbolic & float tolerance
    ig = compute_standard_answer("definite_integral", "x * sin(x)", lower_bound="0", upper_bound="pi")
    ok_pi, _, _ = grade_student_answer(ig, "pi")
    assert ok_pi
    ok_float, _, _ = grade_student_answer(ig, "3.14159")
    assert ok_float
    bad_ig, _, _ = grade_student_answer(ig, "2*pi")
    assert not bad_ig

    # Zero net area trap: integral of sin(x) from 0 to 2*pi == 0
    ig_zero = compute_standard_answer("definite_integral", "sin(x)", lower_bound="0", upper_bound="2*pi")
    ok_zero, _, _ = grade_student_answer(ig_zero, "0")
    assert ok_zero


def test_security_guard_blocks_unsafe_input() -> None:
    d = compute_standard_answer("derivative", "x**2")
    raised = False
    try:
        grade_student_answer(d, "__import__('os').system('echo hack')")
    except ValueError:
        raised = True
    assert raised, "Unsafe expression should raise ValueError"


def test_twenty_problem_regression_cases() -> None:
    cases = {
        "derivative": [
            ("x^3", "3x^2"), ("sin(x^2)", "2x*cos(x^2)"), ("exp(2*x)", "2exp(2x)"),
            ("x*log(x)", "ln(x)+1"), ("x/(x+1)", "1/(x+1)^2"),
        ],
        "extrema": [
            ("x^2", "0"), ("-x^2+2*x", "1"), ("x^3", "无极值"),
            ("x^4-2*x^2", "-1,0,1"), ("x^3-3*x^2+2", "0,2"),
        ],
        "inflection": [
            ("x^3", "0"), ("x^4", "无拐点"), ("x^4-6*x^2", "-1,1"),
            ("(x-2)^3", "2"), ("x^5-10*x^3", "-sqrt(3),0,sqrt(3)"),
        ],
        "definite_integral": [
            ("x^2", "0", "3", "9"), ("sin(x)", "0", "pi", "2"),
            ("sin(x)", "0", "2*pi", "0"), ("x*sin(x)", "pi", "0", "-pi"),
            ("1/x", "1", "2", "ln(2)"),
        ],
    }
    for problem_type, entries in cases.items():
        for expr, *bounds, expected in entries:
            limits = dict(zip(("lower_bound", "upper_bound"), bounds))
            standard = compute_standard_answer(problem_type, expr, **limits)
            assert grade_student_answer(standard, expected)[0], (problem_type, expr, expected)


def test_all_presets_verify_and_full_api_battle_loop() -> None:
    import tempfile

    tmp_dir = Path(tempfile.mkdtemp(prefix="cg_test_"))
    db_mod.DB_PATH = tmp_dir / "test_calculus_gambit.db"

    with running_game(app) as url, GameClient(url) as client:
        # Health & Presets
        h = client.get("/api/health")
        assert h.status_code == 200
        assert h.json()["sympyReady"] is True
        assert h.json()["presetCount"] == 4

        presets = client.get("/api/presets").json()
        assert len(presets) == 4

        # Verify every preset starts cleanly and computes SymPy standard answers
        for p in presets:
            res = client.post(f"/api/presets/{p['presetId']}/start")
            assert res.status_code == 200, f"Preset {p['presetId']} failed: {res.text}"
            b = res.json()
            assert b["hp"] == 5
            assert b["totalProblems"] == 3
            diffs = [item["estimatedDifficulty"] for item in b["problems"]]
            assert diffs == sorted(diffs), "Problems must be sorted ascending by difficulty"

        # Full battle flow on preset-02-extrema
        battle = client.post("/api/presets/preset-02-extrema/start").json()
        bid = battle["battleId"]
        p0, p1, p2 = battle["problems"]

        # Adjust difficulty on p0
        adj = client.post(
            f"/api/battles/{bid}/adjust-difficulty",
            json={"problemId": p0["problemId"], "newDifficulty": 4},
        )
        assert adj.status_code == 200
        assert adj.json()["problems"][0]["timeLimitSec"] == 720

        # Submit wrong answer on p0 -> HP 5 -> 4, redMark added
        wrong = client.post(
            f"/api/battles/{bid}/submit",
            json={"problemId": p0["problemId"], "studentAnswer": "99"},
        ).json()
        assert wrong["correct"] is False
        assert wrong["hpRemaining"] == 4
        assert wrong["redMarkAdded"] is True
        assert wrong["nextHint"] is not None

        # Timeout on p0 -> HP 4 -> 3, resetTimeSec halved
        to = client.post(
            f"/api/battles/{bid}/timeout",
            json={"problemId": p0["problemId"]},
        ).json()
        assert to["hpRemaining"] == 3
        assert to["resetTimeSec"] == 360

        # Solve all 3 problems cleanly
        answers_by_expr = {
            "x**2 - 6*x + 5": "3",
            "x**3 - 3*x**2 + 2": "0, 2",
            "x**3": "none",
        }
        last_move = None
        for idx, prob in enumerate(battle["problems"]):
            ans = answers_by_expr[prob["exprSympy"]]
            sub = client.post(
                f"/api/battles/{bid}/submit",
                json={"problemId": prob["problemId"], "studentAnswer": ans},
            ).json()
            assert sub["correct"] is True, f"Expected correct for {prob['exprSympy']}"
            mv = sub["animationEvent"]["moveVariant"]
            if last_move is not None:
                assert mv != last_move, "Move animation variant should not repeat consecutively"
            last_move = mv
            if idx == 2:
                assert sub["battleCompleted"] is True
                assert sub["settlement"]["stars"] == 2

        # Wrong notebook recorded the mistake
        wn = client.get("/api/wrong-notebook").json()
        assert len(wn) >= 1 and wn[0]["redMark"] is True

        # Profile updated
        prof = client.get("/api/profile").json()
        assert prof["totalBattlesCompleted"] == 1
        assert prof["totalProblemsSolved"] == 3

        # 3-star clean run on preset-01 unlocks black_gold theme
        clean_b = client.post("/api/presets/preset-01-derivative/start").json()
        cbid = clean_b["battleId"]
        deriv_answers = {
            "x**3 - 4*x**2 + 5*x - 2": "3x^2 - 8x + 5",
            "sin(x**2)": "2x*cos(x^2)",
            "x**2*exp(2*x)": "2x*exp(2x) + 2x^2*exp(2x)",
        }
        final_res = None
        for prob in clean_b["problems"]:
            final_res = client.post(
                f"/api/battles/{cbid}/submit",
                json={"problemId": prob["problemId"], "studentAnswer": deriv_answers[prob["exprSympy"]]},
            ).json()
            assert final_res["correct"] is True
        assert final_res["settlement"]["stars"] == 3
        assert "black_gold" in final_res["settlement"]["newlyUnlockedThemes"]

        # Switch theme to black_gold
        th = client.post("/api/profile/theme", json={"themeId": "black_gold"})
        assert th.status_code == 200
        assert th.json()["selectedTheme"] == "black_gold"

        # Verify v3.5 endpoints: worlds, goal adventure, stories, awaitingConfirmation, practice timeout, failure comic
        worlds = client.get("/api/worlds").json()
        assert len(worlds) == 9 and worlds[0]["playable"] is True

        gb = client.post(
            "/api/goal/start",
            json={"goalText": "链式法则专练", "selectedTypes": ["derivative"], "availableMinutes": 15, "mode": "practice"},
        ).json()
        gbid = gb["battleId"]
        assert gb["mode"] == "practice"
        assert gb["totalProblems"] == 3

        story = client.post("/api/stories", json={"battleId": gbid, "goalText": "链式法则专练"}).json()
        assert len(story["missions"]) == 3

        # Parse failure -> awaitingConfirmation, 0 HP loss
        parse_err = client.post(
            f"/api/battles/{gbid}/submit",
            json={"problemId": gb["problems"][0]["problemId"], "studentAnswer": "2*x + (((("},
        ).json()
        assert parse_err["awaitingConfirmation"] is True
        assert parse_err["hpRemaining"] == 5

        # Practice mode timeout -> 0 HP loss
        pto = client.post(
            f"/api/battles/{gbid}/timeout",
            json={"problemId": gb["problems"][0]["problemId"]},
        ).json()
        assert pto["hpRemaining"] == 5

        # Offline wrong submit returns deterministic SymPy ruleMistakeHint
        wrong_deriv = client.post(
            f"/api/battles/{gbid}/submit",
            json={"problemId": gb["problems"][0]["problemId"], "studentAnswer": "999*x"},
        ).json()
        assert wrong_deriv["correct"] is False
        assert wrong_deriv["ruleMistakeHint"] is not None

        # Pre-generate story-aware failure comic (fallback offline, ready online)
        prep = client.post(
            f"/api/battles/{gbid}/failure-comic/prepare",
            json={"missedTopics": ["链式幽灵象"]},
        )
        assert prep.status_code == 200
        comic = prep.json()
        assert len(comic["panels"]) == 4
        assert "链式幽灵象" in comic["panels"][1]["bubble"]

        fetched = client.get(f"/api/battles/{gbid}/failure-comic")
        assert fetched.status_code == 200
        assert len(fetched.json()["panels"]) == 4


if __name__ == "__main__":
    test_offline_mistake_diagnosis_and_combat_outcomes()
    test_sympy_four_problem_types_and_traps()
    test_security_guard_blocks_unsafe_input()
    test_twenty_problem_regression_cases()
    test_all_presets_verify_and_full_api_battle_loop()
    print("ALL TESTS PASSED!")
