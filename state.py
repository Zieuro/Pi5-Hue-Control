"""
The app's own data, kept in data/ (gitignored):
  data/state.json  which bulb is paired: {"address", "name", "adapter"}
  data/saved.json  saved colors and presets (managed by main.py)
"""

import json
import logging
import os
import tempfile
from pathlib import Path

ROOT = Path(__file__).parent
DATA_DIR = ROOT / "data"
STATE_PATH = DATA_DIR / "state.json"
SAVED_PATH = DATA_DIR / "saved.json"

log = logging.getLogger("state")


def atomic_write_json(path: Path, data) -> None:
    """
    Writes JSON atomically: to a temporary file next to the real one, then
    swaps it in with os.replace. A crash or power cut mid-write leaves either
    the old file or the new one, never a half-written mix.
    """
    path.parent.mkdir(exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=f".{path.stem}-", suffix=".tmp")
    try:
        with os.fdopen(fd, "w") as f:
            json.dump(data, f, indent=2)
            f.flush()
            os.fsync(f.fileno())  # make sure the bytes are on disk before the swap
        os.replace(tmp, path)
    except BaseException:
        os.unlink(tmp)
        raise


def load_state() -> dict:
    """The paired bulb, e.g. {"address": ..., "name": ..., "adapter": ...}, or {} if none."""
    try:
        return json.loads(STATE_PATH.read_text())
    except FileNotFoundError:
        return {}
    except ValueError:
        log.exception("Unreadable %s, treating as unpaired", STATE_PATH)
        return {}


def save_state(state: dict) -> None:
    atomic_write_json(STATE_PATH, state)


def migrate_old_files() -> None:
    """
    One-time moves from earlier versions:
      config.json (hand-written bulb address)  -> data/state.json, then deleted
      saved.json in the project folder          -> data/saved.json
    """
    old_config = ROOT / "config.json"
    if old_config.exists():
        try:
            old = json.loads(old_config.read_text())
        except ValueError:
            old = {}
        if old.get("light_address") and not load_state():
            save_state({
                "address": old["light_address"],
                "name": None,  # filled in on the first successful connection
                "adapter": old.get("bluetooth_adapter"),
            })
            log.info("Moved the bulb address from config.json to %s", STATE_PATH)
        old_config.unlink()
        log.info("Removed config.json (pairing now happens in the app)")

    old_saved = ROOT / "saved.json"
    if old_saved.exists() and not SAVED_PATH.exists():
        DATA_DIR.mkdir(exist_ok=True)
        os.replace(old_saved, SAVED_PATH)
        log.info("Moved saved.json to %s", SAVED_PATH)
