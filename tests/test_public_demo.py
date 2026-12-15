from __future__ import annotations

import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from unittest.mock import patch

from http_server import GameClient, running_game
import requests

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))


def test_public_demo() -> None:
    with TemporaryDirectory() as data, patch.dict(os.environ, {
        "GAMBIT_PUBLIC_DEMO": "1",
        "GAMBIT_SESSION_SECRET": "local-test-credentials-only-0123456789",
        "GAMBIT_DB_PATH": str(Path(data) / "game.db"),
        "GAMBIT_MATH_TIMEOUT_SECONDS": "12",
        "VISION_API_KEY": "",
        "IMAGE_API_KEY": "",
    }):
        from backend.main import app
        from backend import vision_service
        from backend.public_demo import COOKIE, JSON_REQUEST_LIMIT
        import backend.math_worker as math_worker

        with running_game(app) as base, GameClient(base) as first, GameClient(base) as second:
            assert first.get("/api/health").json()["status"] == "ok"
            homepage = first.get("/")
            assert homepage.ok and "/assets/index-" in homepage.text
            asset = homepage.text.split('src="/assets/index-', 1)[1].split('"', 1)[0]
            assert first.get("/assets/index-" + asset).ok
            assert first.get("/assets/comic_fail_1.jpg").ok
            assert first.get("/docs").status_code == 404
            assert all(flag in homepage.headers["Set-Cookie"] for flag in ("Secure", "HttpOnly", "SameSite=Lax"))
            # The test client talks to loopback HTTP. Pass the production HTTPS cookie explicitly.
            first.headers["Cookie"] = f"{COOKIE}={homepage.cookies[COOKIE]}"
            second.headers["Cookie"] = f"{COOKIE}={second.get('/').cookies[COOKIE]}"
            first.headers["X-Forwarded-Proto"] = "https"

            preset = first.get("/api/presets").json()[0]["presetId"]
            created = first.post(f"/api/presets/{preset}/start?mode=practice")
            assert created.ok, created.text
            battle = created.json()
            battle_url = f"/api/battles/{battle['battleId']}"
            assert second.get(battle_url).status_code == 404
            assert first.get(battle_url, headers={"X-Forwarded-For": "198.51.100.8"}).ok
            assert first.get(battle_url, headers={"X-Forwarded-For": "203.0.113.10"}).ok
            assert second.get(battle_url, headers={"Cookie": first.headers["Cookie"] + "0"}).status_code == 404
            first.headers["Origin"] = base.replace("http:", "https:")
            assert first.post("/api/stories", headers={"Origin": "https://example.invalid"}).status_code == 403
            first_problem = battle["problems"][0]
            answer = {
                "problemId": first_problem["problemId"],
                "studentAnswer": first_problem["standardAnswer"]["standardDisplay"],
            }
            invalid = first.post(battle_url + "/submit", json=answer | {"studentAnswer": "("}).json()
            assert invalid["awaitingConfirmation"] and invalid["hpRemaining"] == battle["hp"]
            with patch.object(math_worker, "MATH_TIMEOUT_SECONDS", 0.001):
                timed_out = first.post(battle_url + "/submit", json=answer)
            assert timed_out.status_code == 503
            assert first.get(battle_url).json()["hp"] == battle["hp"]
            correct = first.post(battle_url + "/submit", json=answer)
            assert correct.ok and correct.json()["correct"], correct.text
            assert first.post(battle_url + "/submit", json=answer).status_code == 409
            assert first.get("/api/profile").json()["totalProblemsSolved"] == 1
            assert second.get("/api/profile").json()["totalProblemsSolved"] == 0
            first.post(battle_url + "/reveal-answer", json={"problemId": battle["problems"][1]["problemId"]})
            assert first.get("/api/wrong-notebook").json() and second.get("/api/wrong-notebook").json() == []

            with patch.object(vision_service, "VISION_API_KEY", "fake-key"), patch.object(
                vision_service.requests, "post", side_effect=requests.Timeout()
            ) as model:
                for _ in range(4):
                    story = first.post("/api/stories", json={"battleId": battle["battleId"], "goalText": "求导"})
                    assert story.ok and story.json()["source"] == "preset_fallback"
                assert model.call_count == 3
            latest = first.get(battle_url).json()
            assert latest["currentIndex"] == 1 and latest["problems"][0]["status"] == "solved"
            comic = first.post(battle_url + "/failure-comic/prepare", json={})
            assert comic.ok and comic.json()["status"] == "fallback"
            for problem in latest["problems"][1:]:
                final = first.post(battle_url + "/submit", json={
                    "problemId": problem["problemId"],
                    "studentAnswer": problem["standardAnswer"]["standardDisplay"],
                })
                assert final.ok and final.json()["correct"], final.text
            assert final.json()["battleCompleted"]
            assert first.get("/api/profile").json()["totalBattlesCompleted"] == 1
            assert second.get("/api/profile").json()["totalBattlesCompleted"] == 0

            oversized = first.post("/api/stories", data=iter([b"x" * 8192] * (JSON_REQUEST_LIMIT // 8192 + 1)))
            assert oversized.status_code == 413
            token = {"imageBase64": "A" * 32, "privacyMaskedConfirmed": True}
            disabled = second.post("/api/vision/extract-problems", json=token)
            assert disabled.status_code == 503
            for _ in range(12):
                response = second.post("/api/vision/extract-problems", json=token)
            assert response.status_code == 429 and response.headers.get("Retry-After")


if __name__ == "__main__":
    test_public_demo()
    print("PUBLIC DEMO TESTS PASSED!")
