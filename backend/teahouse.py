"""Shared tea house. Personal battle data remains in per-visitor databases."""
from __future__ import annotations

import json
import re
import uuid
from datetime import datetime, timezone
from typing import Annotated, Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field, StrictBool, StringConstraints, field_validator

from .database import shared_db, visitor_id

router = APIRouter(prefix="/api/teahouse", tags=["茶馆"])
Category = Literal["guide", "video", "game"]
Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]


class Post(BaseModel):
    author: Label
    worldId: Label
    topic: Label = "general"
    category: Category
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    content: str = Field(default="", max_length=4000)
    tags: list[Label] = Field(default_factory=list, max_length=12)
    formula: str | None = Field(default=None, max_length=600)
    videoUrl: str | None = Field(default=None, max_length=2048)
    gameCode: str | None = Field(default=None, max_length=112000)

    @field_validator("videoUrl")
    @classmethod
    def validate_url(cls, value: str | None) -> str | None:
        if not value:
            return None
        parts = urlsplit(value)
        if re.search(r"[\s\\\x00-\x1f]", value):
            raise ValueError("无效的视频地址")
        if value.startswith("/api/") or (parts.scheme in {"http", "https"} and parts.hostname):
            return value
        raise ValueError("仅支持 HTTP(S) 或 /api/ 视频地址")


class Reaction(BaseModel):
    action: Literal["like", "bookmark"]
    active: StrictBool


def init_teahouse() -> None:
    with shared_db() as db:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS teahouse_posts (
                id TEXT PRIMARY KEY, world TEXT NOT NULL, category TEXT NOT NULL,
                title TEXT NOT NULL, content TEXT NOT NULL, tags TEXT NOT NULL,
                details TEXT NOT NULL, created_at TEXT NOT NULL,
                likes INTEGER NOT NULL DEFAULT 0 CHECK(likes >= 0),
                bookmarks INTEGER NOT NULL DEFAULT 0 CHECK(bookmarks >= 0)
            );
            CREATE INDEX IF NOT EXISTS teahouse_heat
              ON teahouse_posts((likes + bookmarks) DESC, created_at DESC);
            CREATE TABLE IF NOT EXISTS teahouse_reactions (
                post_id TEXT NOT NULL REFERENCES teahouse_posts(id),
                visitor TEXT NOT NULL, action TEXT NOT NULL,
                PRIMARY KEY(post_id, visitor, action)
            );
        """)


def _visitor(request: Request, response: Response) -> str:
    # Public mode already validates the signed guest cookie.
    if guest := visitor_id.get():
        return guest
    token = request.cookies.get("tea_local", "")
    if not re.fullmatch("[0-9a-f]{32}", token):
        token = uuid.uuid4().hex
        response.set_cookie("tea_local", token, httponly=True, samesite="lax", max_age=604800)
    return token


def _post(row) -> dict:
    return {**json.loads(row["details"]), "id": row["id"], "worldId": row["world"],
            "category": row["category"], "title": row["title"], "content": row["content"],
            "tags": json.loads(row["tags"]), "createdAt": row["created_at"],
            "likes": row["likes"], "bookmarks": row["bookmarks"]}


@router.get("/posts")
def posts(worldId: str = Query("", max_length=64), category: Category | Literal[""] | None = None,
          q: str = Query("", max_length=120), limit: int = Query(100, ge=1, le=100),
          offset: int = Query(0, ge=0), guest: str = Depends(_visitor)) -> list[dict]:
    search = q.strip()
    with shared_db() as db:
        rows = db.execute("""
            SELECT p.*,
                EXISTS(SELECT 1 FROM teahouse_reactions r WHERE r.post_id=p.id
                       AND r.visitor=:guest AND r.action='like') AS liked,
                EXISTS(SELECT 1 FROM teahouse_reactions r WHERE r.post_id=p.id
                       AND r.visitor=:guest AND r.action='bookmark') AS saved
            FROM teahouse_posts p
            WHERE (:world='' OR world=:world) AND (:category IS NULL OR category=:category)
            AND (:q='' OR instr(lower(title || ' ' || content || ' ' || tags), lower(:q))>0)
            ORDER BY (likes+bookmarks) DESC, created_at DESC LIMIT :limit OFFSET :offset
        """, dict(world=worldId, category=category or None, q=search, limit=limit, offset=offset, guest=guest))
        return [{**_post(row), "likedByMe": bool(row["liked"]), "bookmarkedByMe": bool(row["saved"])}
                for row in rows]


@router.post("/posts")
def publish(post: Post, guest: str = Depends(_visitor)) -> dict:
    post_id = uuid.uuid4().hex
    details = post.model_dump(exclude={"title", "content", "worldId", "category", "tags"}, exclude_none=True)
    with shared_db() as db:
        db.execute("""
            INSERT INTO teahouse_posts
            (id, world, category, title, content, tags, details, created_at)
            VALUES(?,?,?,?,?,?,?,?)
        """, (post_id, post.worldId, post.category, post.title, post.content,
              json.dumps(post.tags, ensure_ascii=False), json.dumps(details, ensure_ascii=False),
              datetime.now(timezone.utc).isoformat()))
        return _post(db.execute("SELECT * FROM teahouse_posts WHERE id=?", (post_id,)).fetchone())


@router.post("/posts/{postId}/react")
def react(postId: str, reaction: Reaction, guest: str = Depends(_visitor)) -> dict:
    column = "likes" if reaction.action == "like" else "bookmarks"
    with shared_db() as db:
        db.execute("BEGIN IMMEDIATE")
        if not db.execute("SELECT 1 FROM teahouse_posts WHERE id=?", (postId,)).fetchone():
            raise HTTPException(404, "帖子不存在")
        key = (postId, guest, reaction.action)
        if reaction.active:
            changed = db.execute("INSERT OR IGNORE INTO teahouse_reactions VALUES (?,?,?)", key)
        else:
            changed = db.execute(
                "DELETE FROM teahouse_reactions WHERE post_id=? AND visitor=? AND action=?", key)
        if changed.rowcount:
            db.execute(f"UPDATE teahouse_posts SET {column}=max(0,{column}+?) WHERE id=?",
                       (1 if reaction.active else -1, postId))
        return dict(db.execute("SELECT likes,bookmarks FROM teahouse_posts WHERE id=?", (postId,)).fetchone())
