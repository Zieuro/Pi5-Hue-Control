import argparse
import threading
import time

import uvicorn
import webview

from main import app

parser = argparse.ArgumentParser(description="Start the light panel.")
parser.add_argument(
    "--windowed",
    action="store_true",
    help="open a normal 1024x600 window instead of full screen (handy on a desktop)",
)
args = parser.parse_args()

server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=8000))
thread = threading.Thread(target=server.run, daemon=True)
thread.start()

while not server.started:
    if not thread.is_alive():
        raise SystemExit("Server failed to start")
    time.sleep(0.1)

webview.create_window(
    "Light Panel",
    "http://127.0.0.1:8000",
    fullscreen=not args.windowed,
    width=1024,
    height=600,
)
# private_mode=False keeps a persistent browser profile (in ~/.pywebview),
# so localStorage (saved colors, presets) survives restarts.
webview.start(private_mode=False)
