"""
Connects to one Hue light and toggles it off and on again, to prove the
Bluetooth connection works before the server uses it.

Run from the project folder, with the address (and adapter, if you have
more than one) from find_lights.py:
  .venv/bin/python scripts/test_light.py AA:BB:CC:DD:EE:FF --adapter hci1
or with no arguments, to test the light paired in the app (data/state.json):
  .venv/bin/python scripts/test_light.py

Stop the panel (run.py) first: the bulb takes one connection at a time.
"""

import argparse
import asyncio
import sys
from pathlib import Path

from bleak import BleakScanner

import HueBLE

# Lets this script import state.py from the project folder above it.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from state import load_state  # noqa: E402


# BlueZ reports -127 when it has no signal reading, e.g. for a device it
# only remembers from earlier rather than one it is hearing right now.
NO_READING = -127


async def wait_for_device(scanner: BleakScanner, address: str, timeout: float):
    """Waits until the running scanner hears `address` live. Returns (device, rssi)."""
    loop = asyncio.get_running_loop()
    deadline = loop.time() + timeout
    while loop.time() < deadline:
        for device, adv in scanner.discovered_devices_and_advertisement_data.values():
            if device.address.upper() == address.upper() and adv.rssi != NO_READING:
                return device, adv.rssi
        await asyncio.sleep(0.5)
    return None, None


async def main(address: str, adapter: str | None) -> None:
    # Keep scanning for the whole test. Linux's Bluetooth service (BlueZ) only
    # keeps a temporary record of an unpaired device and can forget it when
    # scanning stops, which makes the connect fail with "device disappeared".
    #
    # The scan also picks the adapter: HueBLE later connects through
    # whichever adapter found the bulb. With no adapter given, bleak uses
    # the first one, which may not be the one that hears the bulb best.
    bluez = {"adapter": adapter} if adapter else {}
    async with BleakScanner(bluez=bluez) as scanner:
        # HueBLE needs a "BLEDevice", which we get by having bleak (the
        # Bluetooth library HueBLE is built on) hear the bulb over the air.
        # Hue bulbs can go 30+ seconds between adverts, so wait a while.
        print(f"Looking for {address} on {adapter or 'the default adapter'} (up to 60 s)...")
        device, rssi = await wait_for_device(scanner, address, timeout=60)
        if device is None:
            print("Not found. Is the bulb powered and in range? Try find_lights.py.")
            return
        print(f"Found {device.name or address}, signal {rssi} dBm", end="")
        print(" (weak: move closer if connecting fails)" if rssi < -80 else "")

        await toggle(HueBLE.HueBleLight(device), device.name or address)


async def toggle(light: HueBLE.HueBleLight, label: str) -> None:
    try:
        # connect() also pairs on the first run, which needs pairing mode.
        print(f"Connecting to {label} (can take up to 30 s)...")
        await light.connect()

        # Read the light's current state so we know what to toggle from.
        await light.poll_state()
        print(f"Connected. on={light.power_state} brightness={light.brightness}/254")

        was_on = bool(light.power_state)
        print(f"Turning {'off' if was_on else 'on'}...")
        await light.set_power(not was_on)
        await asyncio.sleep(3)

        print(f"Turning {'on' if was_on else 'off'} again...")
        await light.set_power(was_on)
        print("Done. The connection works.")

    except HueBLE.HueBleError as e:
        # Every HueBLE error (connecting, pairing, reading, writing) inherits
        # from HueBleError, so one except catches them all.
        print(f"Failed: {type(e).__name__}: {e}")
        print("Things to check:")
        print(" - First connection? Put the bulb in pairing mode and retry.")
        print(" - Close the Hue app on your phone: the bulb takes one Bluetooth connection at a time.")
        print(" - Weak signal? Run find_lights.py to see which adapter hears it best.")
    finally:
        await light.disconnect()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Toggle a Hue light off and on.")
    parser.add_argument("address", nargs="?", help="bulb address (default: the paired light)")
    parser.add_argument("--adapter", help="Bluetooth adapter, e.g. hci1 (default: the paired light's)")
    args = parser.parse_args()

    paired = load_state()
    address = args.address or paired.get("address")
    if not address:
        sys.exit(
            "Give an address: scripts/test_light.py AA:BB:CC:DD:EE:FF\n"
            "(find one with scripts/find_lights.py), or pair a light in the app first."
        )
    adapter = args.adapter or (paired.get("adapter") if address == paired.get("address") else None)
    asyncio.run(main(address, adapter))
