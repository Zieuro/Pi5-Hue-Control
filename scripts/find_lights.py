"""
Scans for nearby Philips Hue Bluetooth lights and prints their names,
addresses, and how well each Bluetooth adapter hears them.

Put the bulb in pairing mode first, or it may not show up:
  Hue app -> Settings -> Voice Assistants -> Amazon Alexa (or Google Home)
  -> Make Discoverable

Run from the project folder:
  .venv/bin/python scripts/find_lights.py
"""

import asyncio
from pathlib import Path

from bleak import BleakScanner
from HueBLE.scan import is_hue_ble_device

SCAN_SECONDS = 20

# BlueZ reports -127 when it has no signal reading for an advert.
NO_READING = -127


def list_adapters() -> list[str]:
    """Bluetooth adapters on this machine, e.g. ["hci0", "hci1"] (Linux only)."""
    return sorted(p.name for p in Path("/sys/class/bluetooth").glob("hci*") if ":" not in p.name)


async def scan(adapter: str, found: dict) -> None:
    """Listens on one adapter, recording the best signal per (light, adapter)."""

    def on_advert(device, adv) -> None:
        # HueBLE's check: Hue lights advertise a service ID only Hue uses.
        if not is_hue_ble_device(device, adv) or adv.rssi == NO_READING:
            return
        entry = found.setdefault(device.address, {"name": device.name, "rssi": {}})
        entry["rssi"][adapter] = max(entry["rssi"].get(adapter, -999), adv.rssi)

    async with BleakScanner(on_advert, bluez={"adapter": adapter}):
        await asyncio.sleep(SCAN_SECONDS)


async def main() -> None:
    adapters = list_adapters() or ["hci0"]
    print(f"Scanning for Hue lights for {SCAN_SECONDS} seconds on {', '.join(adapters)}...")
    print("(The bulb needs to be in pairing mode: Hue app -> Settings -> Voice Assistants")
    print(" -> Alexa or Google -> Make Discoverable)\n")

    found: dict = {}
    # Scan on every adapter at the same time.
    await asyncio.gather(*(scan(a, found) for a in adapters))

    if not found:
        print("No Hue lights found. Check the bulb is powered, in pairing mode, and nearby.")
        return

    print(f"Found {len(found)} light(s):")
    for address, entry in found.items():
        print(f"  {entry['name'] or '(no name)'}  {address}")
        for adapter, rssi in sorted(entry["rssi"].items(), key=lambda kv: -kv[1]):
            note = "  <- weak" if rssi < -80 else ""
            print(f"      {adapter}: {rssi} dBm{note}")

    print("\nSignal: around -60 is good, -70 is fine, below -80 connections often fail.")
    print('Put the address in config.json as "light_address".')
    if len(adapters) > 1:
        print('You have several adapters: put the strongest in config.json as "bluetooth_adapter".')


if __name__ == "__main__":
    asyncio.run(main())
