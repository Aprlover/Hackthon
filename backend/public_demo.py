"""Controls used when the same-origin game is exposed through the HTTPS proxy."""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import re
import secrets
import time
from collections import OrderedDict

from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from .config import VIDEO_REQUEST_LIMIT
from .database import visitor_id

APP_ORIGINS = ("http://localhost", "https://localhost", "capacitor://localhost")
COOKIE = "gambit_visitor"
IMAGE_REQUEST_LIMIT = 12 * 1024 * 1024
JSON_REQUEST_LIMIT = 128 * 1024
LEARNING_REQUEST_LIMIT = 512 * 1024
LEARNING_ROUTES = {"/api/ai/generate-game", "/api/ai/summarize-courseware"}


class PublicDemoMiddleware:
    def __init__(self, app: ASGIApp, *, secret: str) -> None:
        self.app = app
        self.secret = secret.encode()
        self.windows: OrderedDict[tuple[str, str], tuple[float, int]] = OrderedDict()
        self.battle_locks = [asyncio.Lock() for _ in range(64)]

    def _signature(self, guest: str) -> str:
        return hmac.new(self.secret, guest.encode(), hashlib.sha256).hexdigest()

    def _guest(self, request: Request) -> tuple[str, bool]:
        guest, _, signature = request.cookies.get(COOKIE, "").partition(".")
        if re.fullmatch(r"[a-f0-9]{32}", guest) and re.fullmatch(r"[a-f0-9]{64}", signature):
            if hmac.compare_digest(signature, self._signature(guest)):
                return guest, False
        return secrets.token_hex(16), True

    def _take(self, key: tuple[str, str], limit: int) -> int:
        now = time.monotonic()
        while self.windows:
            first = next(iter(self.windows))
            if self.windows[first][0] > now:
                break
            self.windows.popitem(last=False)
        end, used = self.windows.get(key, (now + 60, 0))
        if used >= limit:
            return max(1, int(end - now + 1))
        self.windows[key] = (end, used + 1)
        if len(self.windows) > 8192:
            self.windows.popitem(last=False)
        return 0

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        path = scope["path"]
        api = path.startswith("/api/") and path != "/api/health"
        if not api and path != "/":
            await self.app(scope, receive, send)
            return

        request = Request(scope)
        guest, issue_cookie = self._guest(request)
        if api:
            ip = request.client.host if request.client else "unknown"
            image = path.startswith("/api/vision/")
            learning = path.rstrip("/") in LEARNING_ROUTES
            expensive = image or learning or path in {"/api/stories", "/api/teacher/videos/generate-script"} or "/failure-comic" in path
            if path == "/api/battles/start" and request.query_params.get("training", "").lower() not in ("", "false", "0"):
                expensive = True
            category = "ai" if expensive else "game"
            ip_limit, guest_limit = (24, 12) if expensive else (240, 90)
            if path.startswith("/api/teacher/tasks/") and path.endswith("/start"):
                category, ip_limit, guest_limit = "classroom_join", 60, 10
            elif path.startswith("/api/student/join/"):
                category, ip_limit, guest_limit = "classroom_page", 120, 12
            elif path == "/api/student/inbox":
                # Shared classroom Wi-Fi must not consume the battle budget on refresh.
                category, ip_limit, guest_limit = "inbox", 1800, 24
            elif path == "/api/student/enroll":
                category, ip_limit, guest_limit = "enroll", 120, 8
            retry = self._take((ip, category), ip_limit)
            if not retry:
                retry = self._take((guest, category), guest_limit)
            if retry:
                reply = JSONResponse(
                    {"detail": "请求太频繁，请稍后再试。"}, status_code=429, headers={"Retry-After": str(retry)}
                )
                await reply(scope, receive, send)
                return

            writes = request.method not in {"GET", "HEAD", "OPTIONS"}
            upload = path == "/api/teacher/videos" and request.headers.get("content-type", "").lower().startswith("multipart/form-data")
            if writes:
                origin = request.headers.get("origin")
                if origin and origin not in APP_ORIGINS and origin != f"{request.url.scheme}://{request.headers.get('host')}":
                    await JSONResponse({"detail": "请从游戏页面发起请求。"}, status_code=403)(scope, receive, send)
                    return
                limit = IMAGE_REQUEST_LIMIT if image else JSON_REQUEST_LIMIT
                if learning:
                    limit = LEARNING_REQUEST_LIMIT
                if upload:
                    limit = VIDEO_REQUEST_LIMIT
                declared_length = request.headers.get("content-length", "")
                too_large = JSONResponse({"detail": "请求内容过大，请缩减后重试。"}, 413)
                if declared_length.isdecimal() and int(declared_length) > limit:
                    await too_large(scope, receive, send)
                    return
            if writes and not upload:
                contents = bytearray()
                while True:
                    message = await receive()
                    if message["type"] == "http.disconnect":
                        return
                    chunk = message.get("body", b"")
                    if len(contents) + len(chunk) > limit:
                        await too_large(scope, receive, send)
                        return
                    contents.extend(chunk)
                    if not message.get("more_body", False):
                        break
                original_receive = receive
                pending_body = True

                async def replay():
                    nonlocal pending_body
                    if pending_body:
                        pending_body = False
                        return {"type": "http.request", "body": bytes(contents)}
                    return await original_receive()

                receive = replay

        async def with_cookie(message):
            if message["type"] == "http.response.start":
                headers = message.setdefault("headers", [])
                headers.append((b"cache-control", b"no-store"))
                if issue_cookie or getattr(request.state, "refresh_enrollment", False):
                    same_site = "None" if request.headers.get("origin") in APP_ORIGINS else "Lax"
                    cookie = f"{COOKIE}={guest}.{self._signature(guest)}; Path=/; Max-Age=604800; Secure; HttpOnly; SameSite={same_site}"
                    headers.append((b"set-cookie", cookie.encode("ascii")))
            await send(message)

        token = visitor_id.set(guest)
        try:
            parts = path.split("/")
            if request.method == "POST" and len(parts) == 5 and parts[2] == "battles":
                lock = self.battle_locks[hash((guest, parts[3])) % len(self.battle_locks)]
                async with lock:
                    await self.app(scope, receive, with_cookie)
            else:
                await self.app(scope, receive, with_cookie)
        finally:
            visitor_id.reset(token)
