"""
The server's one shared connection to the Hue bulb, and pairing.

Which bulb is paired lives in data/state.json (see state.py). At startup, if
one is saved, a background task connects and keeps it connected: HueBLE
reconnects by itself after a dropout, and this task retries whenever the
light is still not connected. Request handlers never wait for a connection:
if the light isn't available they get LightUnavailable right away and the
server answers 503.

Status, as the UI sees it:
  unpaired     no bulb saved
  connecting   first attempt since startup/retry, or reconnecting after a dropout
  connected    connected, paired, and its state has been read
  unreachable  an attempt failed; still retrying in the background
"""

import asyncio
import logging
from pathlib import Path

from bleak import BleakScanner
from bleak.exc import BleakError

import HueBLE
from colors import hex_to_xy, xy_to_hex
from HueBLE.scan import is_hue_ble_device
from state import load_state, save_state

log = logging.getLogger("light")

# BlueZ reports -127 when it has no signal reading for a device.
NO_READING = -127
# How long to listen for the bulb before a connection attempt counts as failed.
# Hue bulbs can go 30+ seconds between adverts.
FIND_TIMEOUT = 60
# How long the pairing screen's scan listens for lights.
SCAN_SECONDS = 10
# Longest a whole pairing attempt (find + connect + pair + read state) may take.
PAIR_TIMEOUT = 90
# Longest a single command to the bulb may take before we give up.
COMMAND_TIMEOUT = 10
# Seconds between connection checks; grows after failures up to the max.
CHECK_INTERVAL = 5
MAX_RETRY_DELAY = 60

ERRORS = (HueBLE.HueBleError, BleakError, TimeoutError)


class LightUnavailable(Exception):
    """The bulb can't be reached right now. The message says why."""


class NotPaired(Exception):
    """An action needs a paired bulb and there isn't one."""


def list_adapters() -> list[str | None]:
    """Bluetooth adapters on this machine, e.g. ["hci0", "hci1"]. [None] = let bleak pick."""
    names = sorted(
        p.name for p in Path("/sys/class/bluetooth").glob("hci*") if ":" not in p.name
    )
    return names or [None]


def _bluez(adapter: str | None) -> dict:
    return {"adapter": adapter} if adapter else {}


class Light:
    def __init__(self) -> None:
        # The paired bulb (from data/state.json), or None when unpaired.
        self.address: str | None = None
        self.name: str | None = None
        self.adapter: str | None = None

        self._light: HueBLE.HueBleLight | None = None
        self._task: asyncio.Task | None = None
        # One command at a time, so a fast slider can't pile up overlapping writes.
        self._lock = asyncio.Lock()
        # One pair/forget at a time, and one scan at a time.
        self._pair_lock = asyncio.Lock()
        self._scan_lock = asyncio.Lock()
        # Why the light isn't connected (shown on the "Can't reach" screen).
        self.problem: str | None = None
        # True once the first full state read after connecting has finished,
        # so we never report "connected" with an empty state.
        self._ready = False
        # True after a failed attempt, until one succeeds or retry() is called.
        self._failed = False
        self._delay = CHECK_INTERVAL
        # Set by retry() to cut the background task's wait short.
        self._wake = asyncio.Event()
        # address -> adapter that heard it best, from the last scan.
        self._scan_adapters: dict[str, str | None] = {}

    # ---- lifecycle ---------------------------------------------------------

    def start(self) -> None:
        """At server startup: if a bulb is saved, start connecting in the background."""
        saved = load_state()
        self.address = saved.get("address")
        self.name = saved.get("name")
        self.adapter = saved.get("adapter")
        if self.address:
            self._start_loop()
        else:
            log.info("No light paired yet: pair one from the app")

    async def stop(self) -> None:
        """At server shutdown: stop the background task and disconnect cleanly."""
        await self._stop_loop()

    def _start_loop(self) -> None:
        self._failed = False
        self.problem = None
        self._delay = CHECK_INTERVAL
        self._task = asyncio.create_task(self._keep_connected())

    async def _stop_loop(self) -> None:
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None
        if self._light:
            await self._light.disconnect()
        self._light = None
        self._ready = False

    async def _keep_connected(self) -> None:
        while True:
            if not self.connected:
                try:
                    self._ready = False
                    self._light = await self._open(self.address, self.adapter, self._light)
                    self._ready = True
                    self._failed = False
                    self.problem = None
                    self._delay = CHECK_INTERVAL
                    self._remember_name(self._light)
                    log.info("Connected to %s (%s)", self.name, self.address)
                except (*ERRORS, LightUnavailable) as e:
                    self._failed = True
                    self.problem = str(e)
                    log.warning("Can't reach %s: %s (retrying in %ss)", self.address, e, self._delay)
                    self._delay = min(self._delay * 2, MAX_RETRY_DELAY)
                except Exception:
                    # Anything unexpected: log it, keep the server alive, retry.
                    self._failed = True
                    self.problem = "Unexpected error (see log)"
                    log.exception("Unexpected error connecting to the light")
                    self._delay = min(self._delay * 2, MAX_RETRY_DELAY)
            # Wait for the next check, or until retry() wakes us.
            self._wake.clear()
            try:
                await asyncio.wait_for(self._wake.wait(), self._delay)
            except TimeoutError:
                pass

    async def _open(
        self, address: str, adapter: str | None, light: HueBLE.HueBleLight | None = None
    ) -> HueBLE.HueBleLight:
        """
        Connects to `address` and reads its state. Reuses `light` if given (so
        HueBLE's own reconnects keep working), otherwise finds the bulb first.
        """
        created = light is None
        try:
            # Scan while connecting so BlueZ keeps an up-to-date record of the
            # bulb (see scripts/test_light.py).
            async with BleakScanner(bluez=_bluez(adapter)) as scanner:
                if light is None:
                    light = HueBLE.HueBleLight(await self._find(scanner, address, FIND_TIMEOUT))
                await light.connect()
            # Read the full state once (also the bulb's real mired range);
            # after this the bulb pushes changes to HueBLE's cache.
            await light.poll_state()
            return light
        except BaseException:
            # Don't leave a half-open connection to a bulb we just created.
            if created and light is not None:
                await light.disconnect()
            raise

    @staticmethod
    async def _find(scanner: BleakScanner, address: str, timeout: float):
        loop = asyncio.get_running_loop()
        deadline = loop.time() + timeout
        while loop.time() < deadline:
            for device, adv in scanner.discovered_devices_and_advertisement_data.values():
                if device.address.upper() == address.upper() and adv.rssi != NO_READING:
                    return device
            await asyncio.sleep(0.5)
        raise LightUnavailable(f"Not heard within {timeout}s. Is it powered and in range?")

    def _remember_name(self, light: HueBLE.HueBleLight) -> None:
        # Prefer the name from the Hue app; fall back to the Bluetooth name.
        name = light.name_in_app or light.name
        if name and name != self.name:
            self.name = name
            self._save()

    def _save(self) -> None:
        save_state({"address": self.address, "name": self.name, "adapter": self.adapter})

    # ---- pairing -----------------------------------------------------------

    async def scan(self) -> list[dict]:
        """
        Listens for Hue lights on every adapter for SCAN_SECONDS.
        Returns [{name, address, signal}], strongest signal first.
        """
        async with self._scan_lock:
            found: dict[str, dict] = {}

            async def listen(adapter: str | None) -> None:
                def on_advert(device, adv) -> None:
                    if adv.rssi == NO_READING or not is_hue_ble_device(device, adv):
                        return
                    address = device.address.upper()
                    best = found.get(address)
                    if best is None or adv.rssi > best["signal"]:
                        found[address] = {
                            "name": device.name or (best and best["name"]) or "Hue light",
                            "address": address,
                            "signal": adv.rssi,
                            "adapter": adapter,
                        }

                async with BleakScanner(on_advert, bluez=_bluez(adapter)):
                    await asyncio.sleep(SCAN_SECONDS)

            try:
                await asyncio.gather(*(listen(a) for a in list_adapters()))
            except BleakError as e:
                raise LightUnavailable(f"Bluetooth scan failed: {e}") from e

            # Remember which adapter heard each light best, for pair().
            self._scan_adapters = {a: f["adapter"] for a, f in found.items()}
            lights = sorted(found.values(), key=lambda f: -f["signal"])
            return [{k: f[k] for k in ("name", "address", "signal")} for f in lights]

    async def pair(self, address: str) -> None:
        """
        Connects to `address` (pairing at the Bluetooth level if needed) and,
        only if that works, saves it as the paired bulb. On failure the
        previously paired bulb, if any, is kept and reconnected.
        """
        address = address.upper()
        async with self._pair_lock:
            if address in self._scan_adapters:
                adapter = self._scan_adapters[address]
            elif address == self.address:
                adapter = self.adapter
            else:
                adapter = None  # not from the last scan: let bleak pick

            # Free the radio and the old bulb's connection while we try.
            had_old = self.address is not None
            await self._stop_loop()

            try:
                async with asyncio.timeout(PAIR_TIMEOUT):
                    light = await self._open(address, adapter)
            except HueBLE.PairingError as e:
                self._resume(had_old)
                raise LightUnavailable(
                    "The light refused to pair. Put it back in pairing mode and try again."
                ) from e
            except TimeoutError as e:
                self._resume(had_old)
                raise LightUnavailable("Pairing took too long. Move closer and try again.") from e
            except LightUnavailable as e:
                self._resume(had_old)
                raise LightUnavailable(f"Couldn't find the light. {e}") from e
            except ERRORS as e:
                self._resume(had_old)
                raise LightUnavailable(f"Couldn't connect to the light: {e}") from e

            # It worked: this is now the paired bulb.
            self.address, self.adapter, self.name = address, adapter, None
            self._light, self._ready = light, True
            self._remember_name(light)  # also saves data/state.json
            self._start_loop()  # watches the connection from here on
            log.info("Paired with %s on %s", self.name or address, adapter or "the default adapter")

    def _resume(self, had_old: bool) -> None:
        """After a failed pairing: go back to the previously paired bulb, if any."""
        if had_old:
            self._start_loop()

    async def forget(self) -> None:
        """Disconnects and clears the saved bulb, back to unpaired."""
        async with self._pair_lock:
            await self._stop_loop()
            log.info("Forgot %s", self.name or self.address)
            self.address = self.name = self.adapter = None
            self.problem = None
            self._failed = False
            save_state({})

    def retry(self) -> None:
        """Tries to reconnect to the saved bulb now, instead of waiting for the next retry."""
        if not self.address:
            raise NotPaired("No light is paired")
        self._failed = False  # shows "connecting" until this attempt finishes
        self.problem = None
        self._delay = CHECK_INTERVAL
        if self._task is None or self._task.done():
            self._start_loop()
        self._wake.set()

    # ---- state -------------------------------------------------------------

    @property
    def connected(self) -> bool:
        # "available" = connected AND paired, i.e. able to take commands.
        return self._ready and self._light is not None and self._light.available

    @property
    def status(self) -> str:
        if not self.address:
            return "unpaired"
        if self.connected:
            return "connected"
        return "unreachable" if self._failed else "connecting"

    def state(self) -> dict:
        """Current state from HueBLE's cache. No Bluetooth traffic."""
        status = self.status
        result = {
            "status": status,
            "name": self.name,
            "problem": self.problem if status == "unreachable" else None,
            "on": None,
            "brightness": None,
            "color": None,
        }
        light = self._light
        if status != "connected" or light is None:
            return result

        brightness = light.brightness
        if light.colour_temp_mode and light.colour_temp:
            result["color"] = {"mireds": light.colour_temp}
        elif light.colour_xy and light.colour_xy not in ((0.0, 0.0), (1.0, 1.0)):
            result["color"] = {"hex": xy_to_hex(*light.colour_xy)}
        result["on"] = light.power_state
        # HueBLE uses 1–254; the UI uses 1–100.
        result["brightness"] = None if brightness is None else max(1, round(brightness / 254 * 100))
        return result

    # ---- commands ----------------------------------------------------------

    async def _run(self, action: str, make_call) -> None:
        """Runs one HueBLE call, turning any failure into LightUnavailable."""
        if not self.address:
            raise LightUnavailable("No light is paired")
        if not self.connected or self._light is None:
            raise LightUnavailable(self.problem or "The light isn't connected yet")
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
light = Light()
