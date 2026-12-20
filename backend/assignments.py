"""Durable class inbox and anonymous, first-submission statistics."""
from __future__ import annotations

import json
import re
import secrets
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field

from . import classroom, database

router = APIRouter()


def init_assignments() -> None:
    with database.shared_db() as db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS teaching_groups (
                code TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS group_members (
                group_code TEXT NOT NULL, learner TEXT NOT NULL,
                PRIMARY KEY(group_code, learner)
            );
            CREATE INDEX IF NOT EXISTS members_by_learner ON group_members(learner);
            CREATE TABLE IF NOT EXISTS group_tasks (
                task TEXT PRIMARY KEY, group_code TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS tasks_by_group ON group_tasks(group_code);
            CREATE TABLE IF NOT EXISTS task_inbox (
                task TEXT NOT NULL, learner TEXT NOT NULL, started INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY(task, learner)
            );
            CREATE INDEX IF NOT EXISTS inbox_by_learner ON task_inbox(learner);
            CREATE TABLE IF NOT EXISTS task_results (
                task TEXT NOT NULL, learner TEXT NOT NULL, number INTEGER NOT NULL,
                first_wrong INTEGER NOT NULL, solved INTEGER NOT NULL,
                PRIMARY KEY(task, learner, number)
            );
        """)


def learner_id(request: Request, response: Response) -> str:
    # On the public host only the middleware's validated guest is trusted.
    if guest := database.visitor_id.get():
        return guest
    cookie = request.cookies.get("class_local", "")
    if not re.fullmatch(r"[a-f0-9]{32}", cookie):
        cookie = secrets.token_hex(16)
        response.set_cookie("class_local", cookie, httponly=True, samesite="lax", max_age=604800)
    return "local:" + cookie


Learner = Annotated[str, Depends(learner_id)]


class Group(BaseModel):
    name: classroom.Title


class Enrollment(BaseModel):
    classCode: str = Field(pattern=r"^[0-9]{8}$")


@router.post("/api/teacher/classes", dependencies=[classroom.TeacherAccess])
def create_group(req: Group):
    with database.shared_db() as db:
        for _ in range(8):
            code = str(10000000 + secrets.randbelow(90000000))
            if db.execute("INSERT OR IGNORE INTO teaching_groups VALUES (?,?,?)",
                          (code, req.name, database._now_iso())).rowcount:
                return {"classCode": code, "name": req.name, "members": 0}
    raise HTTPException(503, "请稍后重试创建班级。")


@router.get("/api/teacher/classes", dependencies=[classroom.TeacherAccess])
def groups():
    with database.shared_db() as db:
        return [dict(r) for r in db.execute("""
            SELECT g.code AS classCode, g.name, COUNT(m.learner) AS members
            FROM teaching_groups g LEFT JOIN group_members m ON m.group_code=g.code
            GROUP BY g.code ORDER BY g.created_at DESC
        """)]


@router.post("/api/student/enroll")
def enroll(req: Enrollment, learner: Learner, request: Request):
    with database.shared_db() as db:
        db.execute("BEGIN IMMEDIATE")
        group = db.execute("SELECT name FROM teaching_groups WHERE code=?", (req.classCode,)).fetchone()
        if not group:
            raise HTTPException(404, "班级不存在，请检查 8 位班级码。")
        db.execute("INSERT OR IGNORE INTO group_members VALUES (?,?)", (req.classCode, learner))
        # Also deliver earlier work to late arrivals. Never reset existing progress.
        db.execute("""INSERT OR IGNORE INTO task_inbox(task,learner)
                      SELECT task,? FROM group_tasks WHERE group_code=?""", (learner, req.classCode))
    request.state.refresh_enrollment = True
    return {"name": group["name"], "classCode": req.classCode}


@router.post("/api/student/leave")
def leave(req: Enrollment, learner: Learner):
    with database.shared_db() as db:
        db.execute("DELETE FROM group_members WHERE group_code=? AND learner=?", (req.classCode, learner))
    return {"left": True}


@router.get("/api/student/inbox")
def inbox(learner: Learner, request: Request):
    with database.shared_db() as db:
        db.execute("BEGIN")
        classes = db.execute("""SELECT g.code AS classCode, g.name FROM teaching_groups g
                                JOIN group_members m ON m.group_code=g.code WHERE m.learner=?""", (learner,))
        tasks = db.execute("""
            SELECT t.code AS taskCode, t.title, g.name AS className, t.created_at AS createdAt,
                   t.teacher_note AS teacherNote, json_array_length(t.problems) AS count, i.started,
                   (SELECT COUNT(*) FROM task_results r
                    WHERE r.task=i.task AND r.learner=i.learner AND r.solved=1) AS solved
            FROM task_inbox i JOIN classroom_tasks t ON t.code=i.task
            JOIN group_tasks gt ON gt.task=i.task
            JOIN teaching_groups g ON g.code=gt.group_code
            JOIN group_members m ON m.group_code=g.code AND m.learner=i.learner
            WHERE i.learner=? ORDER BY t.created_at DESC
        """, (learner,))
        memberships = [dict(r) for r in classes]
        # Renew the same signed guest on active school days, without changing guest IDs.
        request.state.refresh_enrollment = bool(memberships) and request.query_params.get("renew") == "1"
        return {"classes": memberships, "tasks": [dict(r) for r in tasks]}


@router.get("/api/teacher/tasks", dependencies=[classroom.TeacherAccess])
def history():
    with database.shared_db() as db:
        rows = db.execute("""
            SELECT t.*, g.name AS className FROM classroom_tasks t
            LEFT JOIN group_tasks gt ON gt.task=t.code
            LEFT JOIN teaching_groups g ON g.code=gt.group_code
            ORDER BY t.created_at DESC LIMIT 100
        """)
        result = []
        for row in rows:
            problems = json.loads(row["problems"])
            result.append({"taskCode": row["code"], "title": row["title"], "mode": row["mode"],
                           "createdAt": row["created_at"], "teacherNote": row["teacher_note"],
                           "className": row["className"], "count": len(problems),
                           "problemTypes": list(dict.fromkeys(p["problemType"] for p in problems))})
        return result


@router.get("/api/teacher/tasks/{task_code}/stats", dependencies=[classroom.TeacherAccess])
def stats(task_code: str):
    task = classroom.load_task(task_code)
    problems = json.loads(task["problems"])
    with database.shared_db() as db:
        db.execute("BEGIN")
        total, started = db.execute("""
            SELECT COUNT(*), COALESCE(SUM(started),0) FROM task_inbox WHERE task=?
        """, (task_code,)).fetchone()
        completed = db.execute("""
            SELECT COUNT(*) FROM (SELECT learner FROM task_results WHERE task=?
                                   GROUP BY learner HAVING SUM(solved)=?)
        """, (task_code, len(problems))).fetchone()[0]
        by_number = {r["number"]: r for r in db.execute("""
            SELECT number, COUNT(*) AS answered, SUM(first_wrong) AS wrong,
                   SUM(first_wrong * solved) AS corrected
            FROM task_results WHERE task=? GROUP BY number
        """, (task_code,))}
    questions = []
    for i, prob in enumerate(problems, 1):
        row = by_number.get(i)
        answered, wrong, corrected = (row["answered"], row["wrong"], row["corrected"]) if row else (0, 0, 0)
        questions.append({"number": i, "stem": prob["stem"], "problemType": prob["problemType"],
                          "answered": answered, "unanswered": total - answered, "wrong": wrong,
                          "corrected": corrected, "errorRate": round(wrong / answered, 4) if answered else None})
    return {"taskCode": task_code, "total": total, "started": started, "completed": completed,
            "questions": questions}
