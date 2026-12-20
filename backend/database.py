from __future__ import annotations

import json
import sqlite3
import threading
from contextlib import closing, contextmanager
from contextvars import ContextVar
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
from typing import Any, Optional

from .config import DB_PATH
from .schemas import BattleStateResponse, ProfileSummaryResponse, StoryPack, ThemeId


visitor_id: ContextVar[str | None] = ContextVar("visitor_id", default=None)
_SCHEMA_LOCK = threading.Lock()


def _open(path: Path) -> sqlite3.Connection:
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    return conn


@contextmanager
def _connect():
    guest = visitor_id.get()
    path = DB_PATH.parent / "visitors" / f"{guest}.sqlite3" if guest else DB_PATH
    if guest:
        with _SCHEMA_LOCK:
            _init_file(path)
    with closing(_open(path)) as conn, conn:
        yield conn


def init_db() -> None:
    _init_file(DB_PATH)


@contextmanager
def shared_db():
    with closing(_open(DB_PATH)) as conn, conn:
        yield conn


@lru_cache(maxsize=256)
def _init_file(path: Path) -> None:
    with closing(_open(path)) as conn, conn:
        conn.execute("PRAGMA journal_mode=WAL").fetchone()
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS battles (
                battle_id TEXT PRIMARY KEY,
                state_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS wrong_notebook (
                entry_id TEXT PRIMARY KEY,
                battle_id TEXT NOT NULL,
                problem_type TEXT NOT NULL,
                stem TEXT NOT NULL,
                expr_sympy TEXT NOT NULL,
                standard_display TEXT NOT NULL,
                reason TEXT NOT NULL,
                red_mark INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS user_profile (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                total_battles INTEGER NOT NULL DEFAULT 0,
                real_homework_battles INTEGER NOT NULL DEFAULT 0,
                total_solved INTEGER NOT NULL DEFAULT 0,
                specimen_json TEXT NOT NULL DEFAULT '{}',
                unlocked_themes_json TEXT NOT NULL DEFAULT '["obsidian_cyan"]',
                selected_theme TEXT NOT NULL DEFAULT 'obsidian_cyan'
            );
            CREATE TABLE IF NOT EXISTS answer_attempts (
                problem_type TEXT PRIMARY KEY,
                total INTEGER NOT NULL DEFAULT 0,
                correct INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS attempt_mistakes (
                tag TEXT PRIMARY KEY,
                total INTEGER NOT NULL
            );
            """
        )
        conn.execute(
            """
            INSERT OR IGNORE INTO user_profile (id, specimen_json, unlocked_themes_json, selected_theme)
            VALUES (1, '{"derivative":0,"extrema":0,"inflection":0,"definite_integral":0}', '["obsidian_cyan"]', 'obsidian_cyan')
            """
        )


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def save_battle(
    battle: BattleStateResponse, meta: Optional[dict[str, Any]] = None,
    *, attempt: tuple[str, bool] | None = None, mistake_tag: str | None = None, question: int | None = None,
) -> None:
    now = _now_iso()
    payload = battle.model_dump()
    if meta:
        payload["_meta"] = meta
    assignment = meta.get("assignment") if meta else None
    with _connect() as conn:
        # Keep the private battle update and the shared anonymous result in one transaction.
        if assignment and visitor_id.get():
            conn.execute("ATTACH DATABASE ? AS classroom", (str(DB_PATH),))
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT state_json FROM battles WHERE battle_id = ?", (battle.battleId,)).fetchone()
        if assignment:
            code, learner = assignment
            if not row:
                conn.execute("""INSERT INTO task_inbox(task,learner,started) VALUES (?,?,1)
                                ON CONFLICT(task,learner) DO UPDATE SET started=1""", (code, learner))
            if attempt and question is not None:
                # Use the paper's ordinal, not the randomly generated per-battle problemId.
                conn.execute("""INSERT INTO task_results(task,learner,number,first_wrong,solved)
                                VALUES (?,?,?,?,?) ON CONFLICT(task,learner,number) DO UPDATE SET
                                solved=MAX(task_results.solved,excluded.solved)""",
                             (code, learner, question, int(not attempt[1]), int(attempt[1])))
        if row:
            existing = json.loads(row["state_json"])
            if existing.get("_story_applied"):
                _apply_story(payload, existing["storyPack"])
        conn.execute(
            """
            INSERT INTO battles (battle_id, state_json, created_at, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(battle_id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at
            """,
            (battle.battleId, json.dumps(payload, ensure_ascii=False), now, now),
        )
        if attempt:
            _record_attempt(conn, *attempt, mistake_tag=mistake_tag)


def _apply_story(battle: dict, story: dict) -> None:
    battle["storyPack"] = story
    battle["_story_applied"] = True
    taunts = {mission["problemId"]: mission["openingTaunt"] for mission in story["missions"]}
    for problem in battle["problems"]:
        if taunt := taunts.get(problem["problemId"]):
            problem["openingTaunt"] = taunt


def save_story(battle_id: str, story: StoryPack) -> None:
    with _connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT state_json FROM battles WHERE battle_id = ?", (battle_id,)).fetchone()
        if row:
            battle = json.loads(row["state_json"])
            _apply_story(battle, story.model_dump())
            conn.execute(
                "UPDATE battles SET state_json = ?, updated_at = ? WHERE battle_id = ?",
                (json.dumps(battle, ensure_ascii=False), _now_iso(), battle_id),
            )


def load_battle(battle_id: str) -> tuple[Optional[BattleStateResponse], dict[str, Any]]:
    with _connect() as conn:
        row = conn.execute("SELECT state_json FROM battles WHERE battle_id = ?", (battle_id,)).fetchone()
        if not row:
            return None, {}
        data = json.loads(row["state_json"])
        meta = data.pop("_meta", {})
        return BattleStateResponse.model_validate(data), meta


def add_wrong_notebook_entry(
    entry_id: str,
    battle_id: str,
    problem_type: str,
    stem: str,
    expr_sympy: str,
    standard_display: str,
    reason: str,
) -> None:
    with _connect() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO wrong_notebook
            (entry_id, battle_id, problem_type, stem, expr_sympy, standard_display, reason, red_mark, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
            """,
            (entry_id, battle_id, problem_type, stem, expr_sympy, standard_display, reason, _now_iso()),
        )


def _review_fields(row) -> dict[str, Any]:
    if not row["state_json"]:
        return {}
    for p in json.loads(row["state_json"]).get("problems", []):
        if "wn-" + p["problemId"] == row["entry_id"]:
            answer = p.get("standardAnswer") or {}
            return {"reviewReady": True, "exprLatex": answer.get("exprLatex"),
                    "standardLatex": answer.get("standardLatex")}
    return {}


def record_review(entry_id: str, battle_id: str, passed: bool) -> bool:
    with _connect() as conn:
        return conn.execute(
            "UPDATE wrong_notebook SET red_mark=? WHERE entry_id=? AND battle_id=?",
            (int(not passed), entry_id, battle_id)
        ).rowcount == 1


def list_wrong_notebook() -> list[dict[str, Any]]:
    with _connect() as conn:
        rows = conn.execute(
            """SELECT w.*, b.state_json FROM wrong_notebook w
               LEFT JOIN battles b ON b.battle_id=w.battle_id
               ORDER BY w.red_mark DESC, w.created_at DESC LIMIT 60"""
        ).fetchall()
        return [
            {
                **_review_fields(r),
                "entryId": r["entry_id"],
                "battleId": r["battle_id"],
                "problemType": r["problem_type"],
                "stem": r["stem"],
                "exprSympy": r["expr_sympy"],
                "standardDisplay": r["standard_display"],
                "reason": r["reason"],
                "redMark": bool(r["red_mark"]),
                "createdAt": r["created_at"],
            }
            for r in rows
        ]


def get_wrong_notebook_entry(entry_id: str) -> dict | None:
    with _connect() as conn:
        row = conn.execute("SELECT * FROM wrong_notebook WHERE entry_id=?", (entry_id,)).fetchone()
        if not row:
            return None
        return {"problemType": row["problem_type"], "stem": row["stem"], "standardDisplay": row["standard_display"]}


def _record_attempt(conn, problem_type: str, correct: bool, *, mistake_tag: str | None) -> None:
    conn.execute(
        """INSERT INTO answer_attempts VALUES (?, 1, ?)
           ON CONFLICT(problem_type) DO UPDATE
           SET total = total + 1, correct = correct + excluded.correct""",
        (problem_type, int(correct)),
    )
    if mistake_tag:
        conn.execute(
            """INSERT INTO attempt_mistakes VALUES (?, 1)
               ON CONFLICT(tag) DO UPDATE SET total=total+1""",
            (mistake_tag,),
        )


def classroom_rollup() -> tuple[dict, int, dict[str, int]]:
    """Sum counts without returning guest identifiers, stems or individual attempts."""
    totals: dict[str, list[int]] = {}
    mistakes: dict[str, int] = {}
    active = 0
    for path in [DB_PATH, *sorted((DB_PATH.parent / "visitors").glob("*.sqlite3"))]:
        with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)) as conn:
            tables = {row[0] for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
            if "answer_attempts" in tables:
                rows = conn.execute("SELECT problem_type, total, correct FROM answer_attempts").fetchall()
                active += bool(rows)
                for topic, total, correct in rows:
                    counts = totals.setdefault(topic, [0, 0, 0])
                    counts[0] += total
                    counts[1] += correct
            if "attempt_mistakes" in tables:
                for tag, count in conn.execute("SELECT tag,total FROM attempt_mistakes"):
                    mistakes[tag] = mistakes.get(tag, 0) + count
            if "wrong_notebook" in tables:
                for topic, red in conn.execute(
                    "SELECT problem_type, COUNT(*) FROM wrong_notebook WHERE red_mark=1 GROUP BY problem_type"
                ):
                    totals.setdefault(topic, [0, 0, 0])[2] += red
    return totals, active, mistakes


def clear_red_mark(entry_id: str) -> bool:
    with _connect() as conn:
        cur = conn.execute("UPDATE wrong_notebook SET red_mark = 0 WHERE entry_id = ?", (entry_id,))
        return cur.rowcount > 0


def clear_red_mark_by_type(problem_type: str, exclude_battle_id: str) -> None:
    """Clear the oldest active red mark from a previous battle when solved cleanly."""
    with _connect() as conn:
        row = conn.execute(
            """
            SELECT entry_id FROM wrong_notebook
            WHERE problem_type = ? AND red_mark = 1 AND battle_id != ?
            ORDER BY created_at ASC LIMIT 1
            """,
            (problem_type, exclude_battle_id),
        ).fetchone()
        if row:
            conn.execute("UPDATE wrong_notebook SET red_mark = 0 WHERE entry_id = ?", (row["entry_id"],))


def get_profile() -> ProfileSummaryResponse:
    with _connect() as conn:
        row = conn.execute("SELECT * FROM user_profile WHERE id = 1").fetchone()
        red_cnt = conn.execute("SELECT COUNT(*) AS c FROM wrong_notebook WHERE red_mark = 1").fetchone()["c"]
        return ProfileSummaryResponse(
            totalBattlesCompleted=row["total_battles"],
            realHomeworkCompleted=row["real_homework_battles"],
            totalProblemsSolved=row["total_solved"],
            specimenCabinet=json.loads(row["specimen_json"]),
            unlockedThemes=json.loads(row["unlocked_themes_json"]),
            selectedTheme=row["selected_theme"],
            redMarkCount=red_cnt,
        )


def record_problem_solved(problem_type: str) -> None:
    with _connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT specimen_json FROM user_profile WHERE id = 1").fetchone()
        cabinet = json.loads(row["specimen_json"])
        cabinet[problem_type] = int(cabinet.get(problem_type, 0)) + 1
        conn.execute(
            "UPDATE user_profile SET total_solved = total_solved + 1, specimen_json = ? WHERE id = 1",
            (json.dumps(cabinet, ensure_ascii=False),),
        )


def record_battle_completed(source_type: str, stars: int) -> list[ThemeId]:
    """Update profile counters & unlock themes: 3-star -> black_gold; 3 real homeworks -> crimson_flame."""
    newly_unlocked: list[ThemeId] = []
    with _connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT * FROM user_profile WHERE id = 1").fetchone()
        total_b = row["total_battles"] + 1
        real_b = row["real_homework_battles"] + (1 if source_type == "photo_homework" else 0)
        themes: list[ThemeId] = json.loads(row["unlocked_themes_json"])

        if stars >= 3 and "black_gold" not in themes:
            themes.append("black_gold")
            newly_unlocked.append("black_gold")
        if real_b >= 3 and "crimson_flame" not in themes:
            themes.append("crimson_flame")
            newly_unlocked.append("crimson_flame")

        conn.execute(
            """
            UPDATE user_profile
            SET total_battles = ?, real_homework_battles = ?, unlocked_themes_json = ?
            WHERE id = 1
            """,
            (total_b, real_b, json.dumps(themes)),
        )
    return newly_unlocked


def select_theme(theme_id: ThemeId) -> ProfileSummaryResponse:
    prof = get_profile()
    if theme_id not in prof.unlockedThemes:
        raise ValueError(f"配色主题 '{theme_id}' 尚未解锁")
    with _connect() as conn:
        conn.execute("UPDATE user_profile SET selected_theme = ? WHERE id = 1", (theme_id,))
    return get_profile()
