"""Loads settings from config.json in the project folder."""

import json
from pathlib import Path

CONFIG_PATH = Path(__file__).parent / "config.json"


def load_config() -> dict:
    """Returns the settings in config.json, or an empty dict if it doesn't exist yet."""
    if not CONFIG_PATH.exists():
        return {}
    return json.loads(CONFIG_PATH.read_text())


def light_address() -> str | None:
    """The bulb's Bluetooth address, e.g. "F6:9B:48:A4:D2:D8", or None if not set."""
    return load_config().get("light_address") or None


def bluetooth_adapter() -> str | None:
    """
    Which Bluetooth adapter to use, e.g. "hci1", or None to let bleak pick
    the first one. Only matters on machines with more than one adapter.
    """
    return load_config().get("bluetooth_adapter") or None
