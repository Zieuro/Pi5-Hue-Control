from typing import Literal

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

app = FastAPI()


class Brightness(BaseModel):
    level: int = Field(ge=1, le=100)


class Color(BaseModel):
    hex: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")


class Temperature(BaseModel):
    # Hue's white range: 153 mireds (6500K, cool) to 500 mireds (2000K, warm).
    mireds: int = Field(ge=153, le=500)


# These must be declared before /api/light/{state}, or that route would match them first.
@app.post("/api/light/brightness")
async def set_brightness(body: Brightness):
    print("brightness", body.level)
    return {"level": body.level}


@app.post("/api/light/color")
async def set_color(body: Color):
    print("color", body.hex)
    return {"hex": body.hex}


@app.post("/api/light/temperature")
async def set_temperature(body: Temperature):
    print("temperature", body.mireds)
    return {"mireds": body.mireds}


@app.post("/api/light/{state}")
async def set_light(state: Literal["on", "off"]):
    print("light", state)
    return {"state": state}

app.mount("/", StaticFiles(directory="frontend/dist", html=True))  # keep last
