"""Run after building frontend/dist: python -B backend/test_assignments.py."""
import os
from pathlib import Path
import secrets
import sys
from tempfile import TemporaryDirectory
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "tests")]
from http_server import GameClient, running_game


def run():
    key = secrets.token_hex(20)
    with TemporaryDirectory() as d, patch.dict(os.environ, {
        "GAMBIT_TEACHER_KEY": key, "GAMBIT_PUBLIC_DEMO": "1",
        "GAMBIT_SESSION_SECRET": secrets.token_hex(32), "GAMBIT_DB_PATH": str(Path(d) / "class.db"),
        "GAMBIT_VIDEO_DIR": d, "GAMBIT_MATH_TIMEOUT_SECONDS": "0", "VISION_API_KEY": "", "IMAGE_API_KEY": "",
    }):
        from backend.main import app
        from backend import database
        assert database.DB_PATH == Path(d) / "class.db"
        with (running_game(app) as url, GameClient(url) as teacher,
              GameClient(url) as a, GameClient(url) as b, GameClient(url) as late):
            for c in [teacher, a, b, late]:
                c.headers["Origin"] = "https://localhost"
                c.headers["Cookie"] = "gambit_visitor=" + c.get("/").cookies["gambit_visitor"]
            teacher.headers["X-Teacher-Key"] = key
            groups = "/api/teacher/classes"
            tasks = "/api/teacher/tasks"
            inbox = "/api/student/inbox"
            enroll = "/api/student/enroll"
            for path in [groups, tasks, tasks + "/123456/stats"]:
                assert a.get(path).status_code == 403
                preflight = a.options(path, headers={"Access-Control-Request-Method": "GET",
                                      "Access-Control-Request-Headers": "content-type,x-teacher-key"})
                assert preflight.headers["Access-Control-Allow-Origin"] == "https://localhost"
                assert preflight.headers["Access-Control-Allow-Credentials"] == "true"
            assert b.post(groups, json={"name": "测试班"}).status_code == 403
            code = teacher.post(groups, json={"name": "测试班"}).json()["classCode"]
            assert len(code) == 8 and code.isdigit()
            membership = {"classCode": code}
            for c in [a, b, a]:
                assert c.post(enroll, json=membership).ok
            assert teacher.get(groups).json()[0]["members"] == 2
            payload = dict(title="同卷测验", problemTypes=["derivative"], count=2, classCode=code)
            assert teacher.post(tasks, json=payload | {"classCode": "00000000"}).status_code == 404
            assert teacher.get(tasks).json() == []
            task = teacher.post(tasks, json=payload).json()
            assert task["delivered"] == 2
            task_id = task["taskCode"]
            assert teacher.get(tasks).json()[0]["taskCode"] == task_id
            assert a.get("/api/student/join/" + task_id).headers["Content-Type"].startswith("text/html")
            assert a.get("/api/student/join/000000").status_code == 404
            assert "gambit_visitor" in a.get(inbox + "?renew=1").cookies
            assert late.get(inbox).json()["tasks"] == []
            assert late.post(enroll, json=membership).ok
            for c in [a, b, late]:
                received = c.get(inbox).json()["tasks"]
                assert len(received) == 1 and received[0]["taskCode"] == task_id and not received[0]["started"]
            start = f"{tasks}/{task_id}/start"
            stats = f"{tasks}/{task_id}/stats"
            assert teacher.get(stats).json()["questions"][0]["errorRate"] is None
            first, second = (c.post(start).json() for c in (a, b))

            def submit(c, game, answer=None, n=0):
                prob = game["problems"][n]
                response = c.post("/api/battles/" + game["battleId"] + "/submit", json={
                    "problemId": prob["problemId"], "studentAnswer": answer or prob["standardAnswer"]["standardDisplay"],
                })
                assert response.ok, response.text
                return response.json()

            assert submit(a, first, "(")["awaitingConfirmation"]
            assert not teacher.get(stats).json()["questions"][0]["answered"]
            for _ in range(2):
                assert not submit(a, first, "981723")["correct"]
            assert submit(b, second)["correct"]
            retry = a.post(start).json()
            assert submit(a, retry)["correct"]
            assert submit(a, retry, n=1)["correct"]
            result = teacher.get(stats).json()
            assert (result["total"], result["started"], result["completed"]) == (3, 2, 1)
            q, other = result["questions"]
            assert (q["errorRate"], q["wrong"], q["answered"], q["unanswered"], q["corrected"]) == (0.5, 1, 2, 1, 1)
            assert other["errorRate"] == 0 and other["unanswered"] == 2
            assert a.get(inbox).json()["tasks"][0]["solved"] == 2
            assert late.post("/api/student/leave", json=membership).ok
            assert teacher.post(tasks, json=payload).json()["delivered"] == 2
            assert late.get(inbox).json()["tasks"] == []
            assert teacher.get(stats).json() == result
            assert len(b.get(inbox).json()["tasks"]) == 2
            del payload["classCode"]
            direct = teacher.post(tasks, json=payload).json()["taskCode"]
            assert len(b.get(inbox).json()["tasks"]) == 2
            assert b.post(f"{tasks}/{direct}/start").ok
            assert teacher.get(f"{tasks}/{direct}/stats").json()["total"] == 1
            print("Assignment contracts passed. First question:", q)


if __name__ == "__main__":
    run()
