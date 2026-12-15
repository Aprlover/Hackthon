from contextlib import contextmanager
import socket
import threading
import time

import requests
import uvicorn


@contextmanager
def running_game(app):
    """Exercise the same TCP server used by the deployment."""
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        listener.listen()
        port = listener.getsockname()[1]
        config = uvicorn.Config(app, log_level="error", forwarded_allow_ips="127.0.0.1")
        server = uvicorn.Server(config)
        thread = threading.Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True)
        thread.start()
        try:
            deadline = time.monotonic() + 10
            while not server.started and thread.is_alive() and time.monotonic() < deadline:
                time.sleep(0.025)
            if not server.started:
                raise RuntimeError("测试服务器启动失败")
            yield f"http://127.0.0.1:{port}"
        finally:
            server.should_exit = True
            thread.join(timeout=10)
            if thread.is_alive():
                raise RuntimeError("测试服务器退出超时")


class GameClient(requests.Session):
    def __init__(self, base_url: str):
        super().__init__()
        self.base_url = base_url
        self.trust_env = False

    def request(self, method, url, **kwargs):
        kwargs.setdefault("timeout", 20)
        return super().request(method, self.base_url + url, **kwargs)
