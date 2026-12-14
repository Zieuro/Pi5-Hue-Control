from typing import Literal

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

app = FastAPI()

@app.post("/api/light/{state}")
async def set_light(state: Literal["on", "off"]):
    print("light", state)
    return {"state": state}

app.mount("/", StaticFiles(directory="frontend/dist", html=True))  # keep last