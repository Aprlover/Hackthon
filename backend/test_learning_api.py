"""Run standalone with py backend/test_learning_api.py. No external model calls."""
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "tests")]
from http_server import GameClient, running_game

POSTS = "/api/teahouse/posts"
GAME = "/api/ai/generate-game"
COURSE = "/api/ai/summarize-courseware"


def check_posts(a, b):
    body = dict(author="学生", category="guide", worldId="axiom", title="导数", tags=["Chain Rule"])
    first = a.post(POSTS, json=body).json()
    assert first["likes"] == 0
    assert a.post(POSTS, json={**body, "videoUrl": "javascript:alert(1)"}).status_code == 422
    assert b.post(POSTS, json={**body, "title": "数字", "category": "video",
                              "videoUrl": "/api/video/123"}).ok
    assert b.get(POSTS, params={"category": "guide", "worldId": "axiom", "q": "chain"}).json()[0]["id"] == first["id"]
    assert b.get(POSTS, params={"worldId": "terra"}).json() == []
    assert b.get(POSTS + "?category=&q=").json()[0]["title"] == "数字"
    target = f"{POSTS}/{first['id']}/react"
    like = dict(action="like", active=True)
    with ThreadPoolExecutor(max_workers=2) as pool:
        totals = list(pool.map(lambda c: c.post(target, json=like).json()["likes"], [a, b]))
    assert sorted(totals) == [1, 2]
    assert a.post(target, json=like).json()["likes"] == 2
    assert a.post(target, json=dict(action="bookmark", active=True)).json()["bookmarks"] == 1
    for _ in range(2):
        assert b.post(target, json=dict(action="like", active=False)).json() == {"likes": 1, "bookmarks": 1}
    assert a.get(POSTS).json()[0]["bookmarkedByMe"]
    assert not b.get(POSTS).json()[0]["likedByMe"]
    assert a.post(POSTS + "/missing/react", json=like).status_code == 404


def check_ai(client):
    body = dict(subject="数学", topicPrompt="辨别偶数", templateId="order_duel", outputFormat="dsl_json")
    assert client.post(GAME, json=body).status_code == 503
    assert client.post(GAME, json={**body, "templateId": "bad"}).status_code == 422
    base = dict(title="练习</script>", objective="选出偶数", ruleBanner="整除")
    row = dict(prompt="哪个是偶数", leftLabel="2", rightLabel="3", winner="left", ruleReason="2可被2整除")
    summary = dict(title="数论", plainCards=[dict(concept="偶数", formalDefinition="被2整除",
                    plainTranslation="可以两两分组", realLifeAnalogy="配对", examMnemonic="看个位", pitfalls=["忘记0"])],
                   flashcards=[dict(frontQuestion="0是偶数吗", backAnswer="是", feynmanPrompt="解释整除")],
                   podcastScript="讲解偶数", extractedKeywords=["整数"])
    with patch("backend.learning_ai._call_chat_completion") as model:
        model.return_value = "{}"
        assert client.post(GAME, json=body).status_code == 502
        model.return_value = json.dumps(dict(**base, duelRounds=[row, row]))
        assert len(client.post(GAME, json=body).json()["dslSpec"]["duelRounds"]) == 2
        page = client.post(GAME, json={**body, "outputFormat": "html5", "previousHtml": "x"*150000}).json()["htmlCode"]
        assert "AXIOM_GAME_RESULT" in page and "练习</script>" not in page
        model.return_value = json.dumps(summary)
        request = dict(subject="数学", fileType="pdf", title="数论", rawText="x"*140000)
        assert client.post(COURSE, json=request).json() == summary
        assert client.post(COURSE, data=b"x"*524289).status_code == 413
        assert client.post(POSTS, data=b"x"*140000).status_code == 413
        for _ in range(12):
            response = client.post(COURSE, json=request)
            if response.status_code == 429:
                break
        assert response.status_code == 429


def check_defeat(client):
    question = dict(tempId="q1", problemType="derivative", stem="求导", exprSympy="x**2")
    for action in ("submit", "timeout"):
        game = client.post("/api/battles/start", json=dict(problems=[question], mode="challenge")).json()
        path = "/api/battles/" + game["battleId"]
        payload = dict(problemId=game["problems"][0]["problemId"], studentAnswer="123")
        for hp in reversed(range(game["hp"])):
            response = client.post(path + "/" + action, json=payload).json()
            assert response["hpRemaining"] == hp and response["battleCompleted"] == (hp == 0), response
        assert response["animationEvent"]["type"] == "none"
        assert not response["settlement"]["triggerFailureComic"]
        final = client.get(path).json()
        assert final["status"] == "completed"
        for op in ("submit", "timeout", "reveal-answer"):
            assert client.post(path + "/" + op, json=payload).status_code == 409
        assert client.get(path).json() == final
        assert sum(q["battleId"] == game["battleId"] for q in client.get("/api/wrong-notebook").json()) == 1


def check_review(a, b):
    question = dict(tempId="q1", problemType="definite_integral", stem="计算定积分",
                    exprSympy="3*x**2+2*x", lowerBound="0", upperBound="2")
    game = a.post("/api/battles/start", json={"problems": [question]}).json()
    path = "/api/battles/" + game["battleId"]
    pid = game["problems"][0]["problemId"]
    wrong = dict(problemId=pid, studentAnswer="11")
    assert not a.post(path + "/submit", json=wrong).json()["correct"]
    before = a.get(path).json()
    notebook = "/api/wrong-notebook"
    entry, = a.get(notebook).json()
    assert entry["reviewReady"] and r"\int_{0}^{2}" in entry["exprLatex"]
    review = notebook + "/" + entry["entryId"] + "/clear?battleId=" + game["battleId"]
    right = dict(problemId=pid, studentAnswer="12")
    assert b.post(review, json=right).status_code == 404
    assert a.post(review, json=dict(problemId=pid, studentAnswer="(")).status_code == 422
    assert not a.post(review + "&assisted=true", json=right).json()["cleared"]
    assert a.post(review, json=right).json()["cleared"]
    assert not a.get(notebook).json()[0]["redMark"]
    assert not a.post(review, json=wrong).json()["correct"]
    assert a.get(notebook).json() == [entry]
    assert a.get(path).json() == before


if __name__ == "__main__":
    with TemporaryDirectory() as data, patch.dict(os.environ, {
        "GAMBIT_PUBLIC_DEMO": "1", "GAMBIT_SESSION_SECRET": "local-tests-only-session-value-012345",
        "GAMBIT_DB_PATH": str(Path(data) / "test.db"), "VISION_API_KEY": "", "IMAGE_API_KEY": "",
    }):
        from backend.main import app
        with running_game(app) as url, GameClient(url) as a, GameClient(url) as b:
            for client in (a, b):
                token = client.get("/").cookies["gambit_visitor"]
                client.headers["Cookie"] = "gambit_visitor=" + token
            origin = {"Origin": "http://localhost"}
            for path in (GAME, "/api/vision/extract-problems"):
                preflight = a.options(path, headers={**origin, "Access-Control-Request-Method": "POST",
                                                     "Access-Control-Request-Headers": "content-type"})
                assert preflight.ok and preflight.headers["Access-Control-Allow-Origin"] == origin["Origin"]
                assert preflight.headers["Access-Control-Allow-Credentials"] == "true"
                assert a.post(path, json={}, headers=origin).status_code == 422
                assert a.post(path, json={}, headers={"Origin": "https://other.invalid"}).status_code == 403
            check_review(a, b)
            check_defeat(b)
            check_posts(a, b)
            check_ai(a)
    print("Learning API contracts passed")
