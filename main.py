import logging
import os
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

from light import LightUnavailable, NotPaired, light
from state import SAVED_PATH, atomic_write_json, migrate_old_files

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Runs once when the server starts. Move files from older versions into
    # data/, then, if a bulb is paired, begin connecting in the background
    # (the server is usable straight away, the bulb joins when it's ready).
    migrate_old_files()
    light.start()
    yield
    # Runs once when the server stops: disconnect cleanly.
    await light.stop()


app = FastAPI(lifespan=lifespan)


@app.exception_handler(LightUnavailable)
async def light_unavailable(request: Request, exc: LightUnavailable):
    # Any endpoint that can't reach the bulb answers 503 "Service Unavailable"
    # with the reason, instead of crashing or hanging.
    return JSONResponse(status_code=503, content={"detail": str(exc)})


@app.exception_handler(NotPaired)
async def not_paired(request: Request, exc: NotPaired):
    # 409 "Conflict": the request doesn't make sense in the current state.
    return JSONResponse(status_code=409, content={"detail": str(exc)})


class Brightness(BaseModel):
    level: int = Field(ge=1, le=100)


class Color(BaseModel):
    hex: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")


class Temperature(BaseModel):
    # Hue's white range: 153 mireds (6500K, cool) to 500 mireds (2000K, warm).
    mireds: int = Field(ge=153, le=500)


@app.get("/api/light")
async def get_light():
    return light.state()


# ---- Pairing ------------------------------------------------------------------


class PairRequest(BaseModel):
    # A Bluetooth address, e.g. "CF:F3:4D:23:14:3B".
    address: str = Field(pattern=r"^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$")


@app.post("/api/pair/scan")
async def pair_scan():
    """Listens for about 10 seconds. Returns [{name, address, signal}], strongest first."""
    return await light.scan()


@app.post("/api/pair")
async def pair(body: PairRequest):
    """Connects to the light and saves it as the paired light only if that works."""
    await light.pair(body.address)
    return light.state()


@app.post("/api/pair/forget")
async def pair_forget():
    await light.forget()
    return light.state()


@app.post("/api/pair/retry")
async def pair_retry():
    light.retry()
    return light.state()


# These must be declared before /api/light/{state}, or that route would match them first.
@app.post("/api/light/brightness")
async def set_brightness(body: Brightness):
    await light.set_brightness(body.level)
    return {"level": body.level}


@app.post("/api/light/color")
async def set_color(body: Color):
    await light.set_color(body.hex)
    return {"hex": body.hex}


@app.post("/api/light/temperature")
async def set_temperature(body: Temperature):
    await light.set_temperature(body.mireds)
    return {"mireds": body.mireds}


@app.post("/api/light/{state}")
async def set_light(state: Literal["on", "off"]):
    await light.set_power(state == "on")
    return {"state": state}


# ---- Saved colors and presets ----------------------------------------------
# Kept in data/saved.json so every screen (the Pi's window, a desktop browser)
# shares one copy, instead of each browser keeping its own in localStorage.

COLOR_SLOTS = 12
PRESET_SLOTS = 6


# The same shapes the UI uses (frontend/src/lib/color.ts). extra="forbid"
# rejects unknown fields, which also lets pydantic tell the shapes apart.
class WheelColor(BaseModel):
    model_config = ConfigDict(extra="forbid")
    h: float = Field(ge=0, le=360)
    s: float = Field(ge=0, le=1)


class WhiteColor(BaseModel):
    model_config = ConfigDict(extra="forbid")
    ct: int = Field(ge=153, le=500)


class WheelPreset(WheelColor):
    brightness: int = Field(ge=1, le=100)


class WhitePreset(WhiteColor):
    brightness: int = Field(ge=1, le=100)


class Saved(BaseModel):
    # None = empty slot.
    colors: list[WheelColor | WhiteColor | None] = Field(
        min_length=COLOR_SLOTS, max_length=COLOR_SLOTS
    )
    presets: list[WheelPreset | WhitePreset | None] = Field(
        min_length=PRESET_SLOTS, max_length=PRESET_SLOTS
    )


EMPTY_SAVED = Saved(colors=[None] * COLOR_SLOTS, presets=[None] * PRESET_SLOTS)


def read_saved() -> Saved:
    """The saved file's contents, or all-empty slots if it's missing or unreadable."""
    try:
        return Saved.model_validate_json(SAVED_PATH.read_text())
    except FileNotFoundError:
        return EMPTY_SAVED
    except ValueError:
        # Corrupt or hand-edited into an invalid shape: move it aside so the
        # next save can't overwrite it, and start empty.
        broken = SAVED_PATH.with_name("saved.json.broken")
        os.replace(SAVED_PATH, broken)
        logging.exception("Unreadable %s, moved to %s", SAVED_PATH.name, broken.name)
        return EMPTY_SAVED


def write_saved(saved: Saved) -> None:
    atomic_write_json(SAVED_PATH, saved.model_dump())


@app.get("/api/saved")
async def get_saved():
    return read_saved().model_dump()


@app.put("/api/saved")
async def put_saved(body: Saved):
    write_saved(body)
    return body.model_dump()


app.mount("/", StaticFiles(directory="frontend/dist", html=True))  # keep last
