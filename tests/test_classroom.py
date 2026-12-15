from __future__ import annotations

import base64
from contextlib import closing
import os
from pathlib import Path
import sqlite3
import sys
from tempfile import TemporaryDirectory
from unittest.mock import patch

from http_server import GameClient, running_game

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))


def _set_guest(client):
    cookie = client.get("/").cookies["gambit_visitor"]
    client.headers["Cookie"] = f"gambit_visitor={cookie}"


def test_classroom_contract():
    with TemporaryDirectory() as directory:
        state = Path(directory)
        key = "test-teacher-key-do-not-use-on-server"
        settings = {
            "GAMBIT_PUBLIC_DEMO": "1", "GAMBIT_SESSION_SECRET": "classroom-local-tests-only-0123456789",
            "GAMBIT_DB_PATH": str(state / "game.db"), "GAMBIT_VIDEO_DIR": str(state / "uploads" / "videos"),
            "GAMBIT_MATH_TIMEOUT_SECONDS": "12", "GAMBIT_TEACHER_KEY": key,
            "VISION_API_KEY": "", "IMAGE_API_KEY": "",
        }
        with patch.dict(os.environ, settings):
            from backend.main import app
            from backend import vision_service
            with running_game(app) as url, GameClient(url) as teacher, GameClient(url) as student, GameClient(url) as other:
                _set_guest(student)
                _set_guest(other)
                teacher.headers["X-Teacher-Key"] = key
                task = {"title": "课堂小测", "problemTypes": ["derivative", "extrema"], "count": 3,
                        "teacherNote": "先核对内层导数。"}
                assert student.post("/api/teacher/tasks", json=task).status_code == 403
                created = teacher.post("/api/teacher/tasks", json=task)
                assert created.ok, created.text
                code = created.json()["taskCode"]
                assert len(code) == 6 and code.isdigit()
                assert teacher.post("/api/teacher/tasks", json=task | {"problemTypes": ["derivative"], "count": 12}).status_code == 422
                start_url = f"/api/teacher/tasks/{code}/start"
                r = student.post(start_url)
                assert r.ok, r.text
                battle = r.json()
                assert battle["totalProblems"] == 3 and battle["goalText"] == task["teacherNote"]
                assert {p["problemType"] for p in battle["problems"]} == {"derivative", "extrema"}
                other_battle = other.post(start_url).json()
                assert other_battle["battleId"] != battle["battleId"]
                assert [p["exprSympy"] for p in other_battle["problems"]] == [p["exprSympy"] for p in battle["problems"]]

                problem = battle["problems"][0]
                submit_url = f"/api/battles/{battle['battleId']}/submit"
                assert student.post(submit_url, json={"problemId": problem["problemId"], "studentAnswer": "("}).json()["awaitingConfirmation"]
                r = student.post(submit_url, json={"problemId": problem["problemId"], "studentAnswer": "999*x"})
                assert r.ok and not r.json()["correct"]
                entry_id = student.get("/api/wrong-notebook").json()[0]["entryId"]
                verify_url = f"/api/wrong-notebook/{entry_id}"
                question = {"studentQuestion": "为什么需要乘内层导数？"}
                assert other.post(verify_url + "/request-verify", json=question).status_code == 404
                assert student.post(verify_url + "/request-verify", json=question).json()["status"] == "pending"
                assert student.get("/api/teacher/verify-queue").status_code == 403
                row = teacher.get("/api/teacher/verify-queue").json()[0]
                assert row["entryId"] == entry_id and "owner" not in row
                decision = {"teacherComment": "应先使用链式法则。", "approved": True}
                assert other.post(verify_url + "/teacher-verify", json=decision).status_code == 403
                assert teacher.post(verify_url + "/teacher-verify", json=decision).json()["teacherVerified"]
                assert teacher.post(verify_url + "/teacher-verify", json=decision).json()["teacherVerified"]
                entry = student.get("/api/wrong-notebook").json()[0]
                assert entry["verificationStatus"] == "approved" and entry["teacherComment"] == decision["teacherComment"]
                assert other.get("/api/wrong-notebook").json() == []

                analytics = teacher.get("/api/teacher/analytics").json()
                assert analytics["totalAttempts"] == 1 and analytics["overallAccuracy"] == 0
                assert analytics["topMistakes"][0]["count"] == 1 and not analytics["activeStudentsMock"]
                demo = teacher.get("/api/teacher/analytics?includeDemoClass=true").json()
                assert demo["totalAttempts"] == 129 and demo["activeStudentsMock"] == 42
                with closing(sqlite3.connect(state / "game.db")) as connection:
                    assert connection.execute("PRAGMA journal_mode").fetchone()[0] == "wal"

                videos = "/api/teacher/videos"
                link = {"title": "求导微课", "topic": "derivative", "videoUrl": "https://example.org/course.mp4",
                        "sourceType": "link", "teacherVerified": True}
                assert teacher.post(videos, json=link).ok
                assert teacher.post(videos, json=link | {"videoUrl": "javascript:void(0)"}).status_code == 422
                assert len(student.get(videos + "?topic=extrema").json()) == 0
                # A container header and binary payload exercise transport, persistence and byte ranges.
                media = b"\x00\x00\x00\x18ftypmp42" + b"\x00\xff\r\n" * 40000
                meta = {"title": "课堂上传", "topic": "derivative", "teacherVerified": "false"}
                assert student.post(videos, files={"file": ("clip.mp4", media)}, data=meta).status_code == 403
                uploaded = teacher.post(videos, files={"file": ("clip.mp4", media)}, data=meta)
                assert uploaded.ok, uploaded.text
                draft = uploaded.json()
                assert student.get(draft["videoUrl"]).status_code == 404
                assert teacher.get(draft["videoUrl"]).content == media
                assert teacher.post(videos, json=link | {"sourceType": "upload", "videoUrl": draft["videoUrl"]}).ok
                playback = student.get(draft["videoUrl"], headers={"Range": "bytes=0-11"})
                assert playback.status_code == 206 and playback.content == media[:12]
                assert teacher.post(videos, files={"file": ("clip.mp4", b"not video")}, data=meta).status_code == 415
                over_limit = media + b"\0" * (25 * 1024 * 1024 - len(media) + 1)
                assert teacher.post(videos, files={"file": ("clip.mp4", over_limit)}, data=meta).status_code == 413

                script = {"topic": "derivative", "title": "链式法则", "focusExpr": "sin(x**2)"}
                assert teacher.post(videos + "/generate-script", json=script).status_code == 503
                scenes = [{"heading": "观察", "latex": "x^2", "durationSec": 5, "narration": "观察内层函数。"}] * 2
                with patch.object(vision_service, "generate_classroom_json", return_value={"scenes": scenes}):
                    r = teacher.post(videos + "/generate-script", json=script)
                assert r.ok and r.json()["teacherVerified"] is False, r.text
                script_id = r.json()["videoId"]
                assert script_id not in {item["videoId"] for item in student.get(videos).json()}
                assert teacher.post(videos, json={"videoId": script_id, "teacherVerified": True}).ok
                assert script_id in {item["videoId"] for item in student.get(videos).json()}

                photo = {"imageBase64": "data:image/png;base64," + base64.b64encode(b"png test data").decode(),
                         "sourceDeclaration": "自有课堂笔记"}
                notes_url = "/api/vision/extract-notes"
                assert student.post(notes_url, json=photo | {"sourceDeclaration": "  "}).status_code == 422
                assert student.post(notes_url, json=photo).status_code == 503
                mock_notes = {"title": "求导笔记", "keyPoints": [{"heading": "幂函数", "summary": "指数减一。"}],
                              "suggestedProblems": [
                                  {"problemType": "derivative", "stem": "求函数导数", "exprSympy": "x**2"},
                                  {"problemType": "derivative", "stem": "识别失败示例", "exprSympy": "("},
                              ]}
                with patch.object(vision_service, "generate_classroom_json", return_value=mock_notes):
                    response = student.post(notes_url, json=photo)
                assert response.ok, response.text
                verified = response.json()["suggestedProblems"]
                assert len(verified) == 1 and verified[0]["sympyVerified"] and verified[0]["standardDisplay"] == "2*x"
                assert not list(state.glob("**/*.png"))


if __name__ == "__main__":
    test_classroom_contract()
    print("V3.6 CLASSROOM CONTRACT TESTS PASSED!")
