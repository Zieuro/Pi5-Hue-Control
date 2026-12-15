"""
The server's one shared connection to the Hue bulb.

A background task connects at startup and keeps the light connected:
HueBLE reconnects by itself after a dropout, and this task retries
whenever the light is still not connected. Request handlers never wait for
a connection: if the light isn't available they get LightUnavailable right
away and the server answers 503.
"""

import asyncio
import logging

from bleak import BleakScanner
from bleak.exc import BleakError

import HueBLE
from colors import hex_to_xy, xy_to_hex
from config import bluetooth_adapter, light_address

log = logging.getLogger("light")

# BlueZ reports -127 when it has no signal reading for a device.
NO_READING = -127
# How long to listen for the bulb before a connection attempt counts as failed.
# Hue bulbs can go 30+ seconds between adverts.
FIND_TIMEOUT = 60
# Longest a single command to the bulb may take before we give up.
COMMAND_TIMEOUT = 10
# Seconds between connection checks; grows after failures up to the max.
CHECK_INTERVAL = 5
MAX_RETRY_DELAY = 60


class LightUnavailable(Exception):
    """The bulb can't be reached right now. The message says why."""


class Light:
    def __init__(self, address: str | None, adapter: str | None) -> None:
        self.address = address
        self.adapter = adapter
        self._light: HueBLE.HueBleLight | None = None
        self._task: asyncio.Task | None = None
        # One command at a time, so a fast slider can't pile up overlapping writes.
        self._lock = asyncio.Lock()
        # Human-readable reason the light isn't connected, for logs and 503s.
        self.problem: str | None = "Connecting…"
        # True once the first full state read after connecting has finished,
        # so we never report "connected" with an empty state.
        self._ready = False

    # ---- lifecycle ---------------------------------------------------------

    def start(self) -> None:
        """Starts the background task that connects and stays connected."""
        if not self.address:
            self.problem = "No light_address in config.json"
            log.warning(self.problem)
            return
        self._task = asyncio.create_task(self._keep_connected())

    async def stop(self) -> None:
        """Stops the background task and disconnects cleanly."""
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        if self._light:
            await self._light.disconnect()

    async def _keep_connected(self) -> None:
        delay = CHECK_INTERVAL
        while True:
            if not self.connected:
                try:
                    await self._connect()
                    self.problem = None
                    delay = CHECK_INTERVAL
                    log.info("Connected to %s", self.address)
                except (HueBLE.HueBleError, BleakError, TimeoutError, LightUnavailable) as e:
                    self.problem = f"Bulb unreachable: {e}"
                    log.warning("%s (retrying in %ss)", self.problem, delay)
                    delay = min(delay * 2, MAX_RETRY_DELAY)
                except Exception:
                    # Anything unexpected: log it, keep the server alive, retry.
                    self.problem = "Bulb unreachable: unexpected error (see log)"
                    log.exception("Unexpected error connecting to the light")
                    delay = min(delay * 2, MAX_RETRY_DELAY)
            await asyncio.sleep(delay)

    async def _connect(self) -> None:
        # Scan while connecting so BlueZ keeps an up-to-date record of the
        # bulb, on the configured adapter (see scripts/test_light.py).
        self._ready = False
        bluez = {"adapter": self.adapter} if self.adapter else {}
        async with BleakScanner(bluez=bluez) as scanner:
            if self._light is None:
                device = await self._find(scanner, timeout=FIND_TIMEOUT)
                # Created once and reused, so HueBLE's own reconnects keep working.
                self._light = HueBLE.HueBleLight(device)
            self.problem = "Connecting…"
            await self._light.connect()
        # Read the full state once (also the bulb's real mired range);
        # after this the bulb pushes changes to HueBLE's cache.
        await self._light.poll_state()
        self._ready = True

    async def _find(self, scanner: BleakScanner, timeout: float):
        loop = asyncio.get_running_loop()
        deadline = loop.time() + timeout
        while loop.time() < deadline:
            for device, adv in scanner.discovered_devices_and_advertisement_data.values():
                if device.address.upper() == self.address.upper() and adv.rssi != NO_READING:
                    return device
            await asyncio.sleep(0.5)
        raise LightUnavailable(f"{self.address} not heard within {timeout}s")

    # ---- state -------------------------------------------------------------

    @property
    def connected(self) -> bool:
        # "available" = connected AND paired, i.e. able to take commands.
        return self._ready and self._light is not None and self._light.available

    def state(self) -> dict:
        """Current state from HueBLE's cache. No Bluetooth traffic."""
        light = self._light
        if not self.connected or light is None:
            return {"connected": False, "problem": self.problem,
                    "on": None, "brightness": None, "color": None}

        brightness = light.brightness
        color = None
        if light.colour_temp_mode and light.colour_temp:
            color = {"mireds": light.colour_temp}
        elif light.colour_xy and light.colour_xy not in ((0.0, 0.0), (1.0, 1.0)):
            color = {"hex": xy_to_hex(*light.colour_xy)}

        return {
            "connected": True,
            "problem": None,
            "on": light.power_state,
            # HueBLE uses 1–254; the UI uses 1–100.
            "brightness": None if brightness is None else max(1, round(brightness / 254 * 100)),
            "color": color,
        }

    # ---- commands ----------------------------------------------------------

    async def _run(self, action: str, make_call) -> None:
        """Runs one HueBLE call, turning any failure into LightUnavailable."""
        if not self.connected or self._light is None:
            raise LightUnavailable(self.problem or "Bulb not connected")
        try:
            async with self._lock, asyncio.timeout(COMMAND_TIMEOUT):
                await make_call(self._light)
        except (HueBLE.HueBleError, BleakError, TimeoutError) as e:
            log.warning("Failed to %s: %s", action, e)
            raise LightUnavailable(f"Couldn't {action}: the bulb didn't respond") from e

    async def set_power(self, on: bool) -> None:
        await self._run("switch the light", lambda bulb: bulb.set_power(on))

    async def set_brightness(self, level: int) -> None:
        """level: 1–100, mapped to HueBLE's 1–254."""
        value = max(1, min(254, round(level / 100 * 254)))
        await self._run("set brightness", lambda bulb: bulb.set_brightness(value))

    async def set_color(self, hex_color: str) -> None:
        x, y = hex_to_xy(hex_color)
        await self._run("set color", lambda bulb: bulb.set_colour_xy(x, y))

    async def set_temperature(self, mireds: int) -> None:
        """Clamped to the range the bulb reports (HueBLE assumes 153–500 if it can't tell)."""
        await self._run("set temperature", lambda bulb: bulb.set_colour_temp(self._clamp_mireds(bulb, mireds)))

    @staticmethod
    def _clamp_mireds(light: HueBLE.HueBleLight, mireds: int) -> int:
        low = light.minimum_mireds or 153
        high = light.maximum_mireds or 500
        return max(low, min(high, mireds))


# The single shared instance main.py uses.
light = Light(light_address(), bluetooth_adapter())
