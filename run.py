import threading
import time

import uvicorn
import webview

from main import app

server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=8000))
thread = threading.Thread(target=server.run, daemon=True)
thread.start()

while not server.started:
    if not thread.is_alive():
        raise SystemExit("Server failed to start")
    time.sleep(0.1)

webview.create_window("Light Panel", "http://127.0.0.1:8000", fullscreen=True)
webview.start(private_mode=False)