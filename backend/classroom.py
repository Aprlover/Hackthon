from __future__ import annotations

import hmac
import json
import secrets
import time
from functools import lru_cache
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field, StringConstraints

from . import config, database, vision_service
from .schemas import BattleMode, ExtractedProblemInput, ProblemType

router = APIRouter()
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
TOPICS: dict[ProblemType, str] = {
    "derivative": "求导与链式法则",
    "higher_derivative": "高阶导数",
    "extrema": "单调性与极值",
    "inflection": "凹凸与拐点",
    "definite_integral": "定积分计算",
    "indefinite_integral": "不定积分",
    "limit": "极限计算",
}
_DEMO_TOPIC_SAMPLES: dict[ProblemType, tuple[int, int, int]] = {
    "derivative": (44, 30, 19),
    "extrema": (32, 23, 14),
    "inflection": (28, 22, 9),
    "definite_integral": (24, 19, 11),
}


def init_classroom() -> None:
    with database.shared_db() as conn:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS classroom_tasks (
                code TEXT PRIMARY KEY, title TEXT NOT NULL, created_at TEXT NOT NULL,
                problems TEXT NOT NULL, mode TEXT NOT NULL, teacher_note TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS classroom_reviews (
                entry_id TEXT PRIMARY KEY, owner TEXT NOT NULL, snapshot TEXT NOT NULL,
                question TEXT NOT NULL, status TEXT NOT NULL, comment TEXT NOT NULL,
                requested_at TEXT NOT NULL, reviewed_at TEXT
            );
            CREATE INDEX IF NOT EXISTS classroom_reviews_owner ON classroom_reviews(owner);
            CREATE TABLE IF NOT EXISTS classroom_videos (
                id TEXT PRIMARY KEY, topic TEXT NOT NULL, card TEXT NOT NULL,
                created_at TEXT NOT NULL, filename TEXT
            );
        """)


def teacher_allowed(key: str) -> bool:
    return bool(config.TEACHER_KEY) and hmac.compare_digest(key.encode(), config.TEACHER_KEY.encode())


def require_teacher(key: Annotated[str, Header(alias="X-Teacher-Key")] = "") -> None:
    if not config.TEACHER_KEY:
        raise HTTPException(503, "教师工作台尚未启用。")
    if not teacher_allowed(key):
        raise HTTPException(403, "请输入有效的教师访问密钥。")


TeacherAccess = Depends(require_teacher)


class ClassroomTask(BaseModel):
    title: Title
    classCode: str | None = Field(default=None, pattern=r"^[0-9]{8}$")
    problemTypes: list[ProblemType] = Field(min_length=1, max_length=7)
    count: int = Field(default=3, ge=1, le=12)
    mode: BattleMode = "challenge"
    teacherNote: str = Field(default="", max_length=160)


class ReviewRequest(BaseModel):
    studentQuestion: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=600)]


class ReviewDecision(BaseModel):
    teacherComment: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=800)]
    approved: bool


def store_task(task: ClassroomTask, problems: list[ExtractedProblemInput]) -> dict:
    timestamp = database._now_iso()
    payload = json.dumps([problem.model_dump() for problem in problems], ensure_ascii=False)
    with database.shared_db() as conn:
        for _ in range(8):
            code = str(100000 + secrets.randbelow(900000))
            row = conn.execute(
                "INSERT OR IGNORE INTO classroom_tasks VALUES (?, ?, ?, ?, ?, ?)",
                (code, task.title, timestamp, payload, task.mode, task.teacherNote),
            )
            if row.rowcount:
                result = {"taskCode": code, "title": task.title, "problemCount": len(problems), "createdAt": timestamp}
                if task.classCode:
                    group = conn.execute("SELECT name FROM teaching_groups WHERE code=?", (task.classCode,)).fetchone()
                    if not group:
                        raise HTTPException(404, "班级不存在，请重新选择。")
                    conn.execute("INSERT INTO group_tasks VALUES (?,?)", (code, task.classCode))
                    sent = conn.execute("""INSERT INTO task_inbox(task,learner)
                                           SELECT ?,learner FROM group_members WHERE group_code=?""",
                                        (code, task.classCode))
                    result.update(className=group["name"], delivered=sent.rowcount)
                return result
    raise HTTPException(503, "课堂口令暂时无法创建，请重试。")


def load_task(code: str):
    with database.shared_db() as conn:
        row = conn.execute("SELECT * FROM classroom_tasks WHERE code = ?", (code.strip().upper(),)).fetchone()
    if row is None:
        raise HTTPException(404, "课堂口令不存在。")
    return row


def _owner() -> str:
    return database.visitor_id.get() or "local"


def _review_payload(row) -> dict:
    status = row["status"]
    return {"entryId": row["entry_id"], "status": status, "teacherVerified": status == "approved",
            "studentQuestion": row["question"], "teacherComment": row["comment"],
            "requestedAt": row["requested_at"], "reviewedAt": row["reviewed_at"]}


def attach_reviews(entries: list[dict]) -> list[dict]:
    if not entries:
        return entries
    with database.shared_db() as conn:
        rows = conn.execute("SELECT * FROM classroom_reviews WHERE owner=?", (_owner(),))
        reviews = {row["entry_id"]: _review_payload(row) for row in rows}
    for entry in entries:
        review = reviews.get(entry["entryId"])
        entry["teacherVerified"] = bool(review and review["teacherVerified"])
        entry["teacherComment"] = review["teacherComment"] if review else ""
        entry["verificationStatus"] = review["status"] if review else "not_requested"
    return entries


@router.post("/api/wrong-notebook/{entry_id}/request-verify")
def request_verification(entry_id: str, req: ReviewRequest):
    entry = database.get_wrong_notebook_entry(entry_id)
    if not entry:
        raise HTTPException(404, "错题记录不存在。")
    snapshot = {key: entry[key] for key in ("problemType", "stem", "standardDisplay")}
    with database.shared_db() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT * FROM classroom_reviews WHERE entry_id=?", (entry_id,)).fetchone()
        if row and row["owner"] != _owner():
            raise HTTPException(409, "这条错题暂时无法提交核验。")
        if row and row["status"] == "approved":
            return _review_payload(row)
        conn.execute(
            """INSERT INTO classroom_reviews VALUES (?, ?, ?, ?, 'pending', '', ?, NULL)
               ON CONFLICT(entry_id) DO UPDATE SET question=excluded.question,
               status='pending', comment='', requested_at=excluded.requested_at, reviewed_at=NULL""",
            (entry_id, _owner(), json.dumps(snapshot, ensure_ascii=False), req.studentQuestion, database._now_iso()),
        )
        return _review_payload(conn.execute("SELECT * FROM classroom_reviews WHERE entry_id=?", (entry_id,)).fetchone())


@router.get("/api/teacher/verify-queue", dependencies=[TeacherAccess])
def verify_queue():
    with database.shared_db() as conn:
        rows = conn.execute(
            "SELECT * FROM classroom_reviews WHERE status='pending' ORDER BY requested_at, entry_id LIMIT 200"
        )
        return [json.loads(row["snapshot"]) | _review_payload(row) for row in rows]


@router.post("/api/wrong-notebook/{entry_id}/teacher-verify", dependencies=[TeacherAccess])
def teacher_verify(entry_id: str, req: ReviewDecision):
    status = "approved" if req.approved else "needs_revision"
    with database.shared_db() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute("SELECT * FROM classroom_reviews WHERE entry_id=?", (entry_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "找不到学生的核验申请。")
        if row["status"] != "pending":
            if row["status"] == status and row["comment"] == req.teacherComment:
                return _review_payload(row)
            raise HTTPException(409, "该申请已处理。")
        conn.execute(
            "UPDATE classroom_reviews SET status=?, comment=?, reviewed_at=? WHERE entry_id=?",
            (status, req.teacherComment, database._now_iso(), entry_id),
        )
        return _review_payload(conn.execute("SELECT * FROM classroom_reviews WHERE entry_id=?", (entry_id,)).fetchone())


@router.get("/api/teacher/analytics", dependencies=[TeacherAccess])
def analytics(includeDemoClass: bool = False):
    counts, active, tags = database.classroom_rollup()
    # Synthetic records are kept out of SQLite and only added when explicitly requested.
    by_topic = []
    if includeDemoClass:
        for tag, count in {"链式法则漏乘内层导数": 16, "把驻点或二阶导零点当结论": 11, "定积分负面积符号误判": 8}.items():
            tags[tag] = tags.get(tag, 0) + count
    total = correct = 0
    for topic, label in TOPICS.items():
        attempts, wins, red = counts.get(topic, [0, 0, 0])
        sample = _DEMO_TOPIC_SAMPLES.get(topic, (0, 0, 0))
        if includeDemoClass:
            attempts += sample[0]
            wins += sample[1]
            red += sample[2]
        total += attempts
        correct += wins
        if topic in _DEMO_TOPIC_SAMPLES or attempts > 0:
            by_topic.append({"problemType": topic, "label": label, "accuracy": round(wins / attempts, 4) if attempts else 0,
                             "redMarkCount": red})
    mistake_total = sum(tags.values())
    mistakes = [{"tag": tag, "count": count, "ratio": round(count / mistake_total, 4)}
                for tag, count in sorted(tags.items(), key=lambda item: (-item[1], item[0]))[:3]]
    suggestion = "目前没有待复盘数据，可先做一组课堂挑战。"
    if mistakes:
        suggestion = f"可优先复盘「{mistakes[0]['tag']}」中的典型题。"
    if total and vision_service.VISION_API_KEY:
        aggregates = json.dumps({"attempts": total, "correct": correct, "topics": by_topic, "mistakes": mistakes},
                                ensure_ascii=False, sort_keys=True)
        suggestion = _model_suggestion(aggregates, int(time.monotonic() // 60)) or suggestion
    return {"totalAttempts": total, "activeStudentsMock": 42 if includeDemoClass else 0, "activeStudents": active,
            "overallAccuracy": round(correct / total, 4) if total else 0, "byProblemType": by_topic,
            "topMistakes": mistakes, "aiTeachingSuggestion": suggestion + " 须由教师核验。",
            "dataNotice": "仅呈现匿名聚合数据。已合入合成演示班级。" if includeDemoClass else "仅呈现匿名聚合数据。"}


@lru_cache(maxsize=32)
def _model_suggestion(aggregates: str, _minute: int) -> str:
    try:
        response = vision_service.generate_classroom_json(
            "根据以下匿名聚合数据给高数教师一条教学建议。只输出含 suggestion 字段的 JSON，80 字以内，"
            "不要编造新的数据，也不要推断个体身份。数据：" + aggregates,
            text_budget=2.0,
        )
        text = response.get("suggestion", "")
        return text.strip()[:80] if isinstance(text, str) else ""
    except (vision_service.ModelUnavailable, ValueError):
        return ""


def mistake_tag(topic: ProblemType, hint: str | None) -> str:
    if hint:
        for clue, tag in (("漏乘链式", "链式法则漏乘内层导数"), ("正负面积", "定积分负面积符号误判"),
                          ("陷阱", "把驻点或二阶导零点当结论"), ("符号完全相反", "正负号与代入顺序"),
                          ("坐标正负号", "坐标正负号")):
            if clue in hint:
                return tag
    return TOPICS[topic] + " · 待复盘"
