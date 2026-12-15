# Pi5 Hue Control

A touchscreen panel for a Raspberry Pi 5 that controls a Philips Hue **Bluetooth** bulb directly, without a Hue Bridge: power, brightness, color, white temperature, saved colors and presets.

It is a small web app in a full-screen window:

| Part | What it does |
|---|---|
| `frontend/` | The UI (Solid + TypeScript + Tailwind). Built into `frontend/dist/`. |
| `main.py` | FastAPI server: serves the UI and the `/api/...` endpoints. |
| `light.py` | The server's one Bluetooth connection to the bulb (uses [HueBLE](https://hueble.readthedocs.io/)). |
| `colors.py` | Converts screen colors (`#rrggbb`) to Hue's XY colors. |
| `state.py` | Reads and safely writes the files in `data/`. |
| `run.py` | Starts the server and opens the full-screen window (pywebview + Qt). |
| `scripts/` | `find_lights.py` and `test_light.py`, for checking Bluetooth by hand. |
| `data/state.json` | Which bulb is paired (written by the pairing screen; yours only, not in git). |
| `data/saved.json` | Saved colors and presets (yours only, not in git). |

## What you need

- A **Raspberry Pi 5** with a touchscreen.
- **Raspberry Pi OS (64-bit) "Trixie"** or newer, desktop version. The older "Bookworm" release won't work: the window uses Qt 6.12, whose Pi packages need a newer system library (glibc 2.39+) than Bookworm has. Check on the Pi:
  ```bash
  uname -m          # must print aarch64 (64-bit)
  ldd --version     # first line must end in 2.39 or higher
  ```
- A Hue **Bluetooth** bulb, already set up in the Hue phone app.

## 1. Bluetooth on the Pi

The server talks to the bulb through BlueZ, Linux's Bluetooth service.

```bash
# Is the Bluetooth service running? Look for "active (running)".
systemctl status bluetooth
# If not, start it now and on every boot:
sudo systemctl enable --now bluetooth

# Is the radio switched on? Look for "Powered: yes".
bluetoothctl show | grep Powered
# If it says "no", or rfkill shows "Soft blocked: yes":
rfkill unblock bluetooth
```

Your user may need to be in the `bluetooth` group to use Bluetooth without `sudo`. Check with `groups`. If `bluetooth` isn't listed:

```bash
sudo usermod -aG bluetooth $USER
# Group changes apply after you log out and back in (or reboot).
```

## 2. Get the code and set up Python

```bash
sudo apt install git python3-venv
cd ~
git clone https://github.com/Zieuro/Pi5-Hue-Control.git
cd Pi5-Hue-Control

# A "virtual environment": a private folder of Python packages for this
# project, so they don't mix with the system's.
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

The install downloads Qt (a few hundred MB), so give it a few minutes.

## 3. Build the UI

The UI is TypeScript and has to be built into plain HTML/JS once, and again after every change to `frontend/`. The build tool is [Bun](https://bun.sh).

```bash
# Install Bun (its official installer), then open a new terminal so `bun` is found.
curl -fsSL https://bun.sh/install | bash

cd ~/Pi5-Hue-Control/frontend
bun install          # download the UI's packages (first time, and after they change)
bun run build        # writes frontend/dist/
```

**Alternative:** build on your desktop instead and copy the result to the Pi:
```bash
# on the desktop, in the project folder:
cd frontend && bun run build && cd ..
rsync -a --delete frontend/dist/ <user>@<pi-hostname>.local:~/Pi5-Hue-Control/frontend/dist/
```

## 4. Run it and pair the bulb

```bash
cd ~/Pi5-Hue-Control
.venv/bin/python run.py              # full screen
.venv/bin/python run.py --windowed   # 1024×600 window, handy for testing
```

The first time, the panel shows **Pair your Hue light**. The Pi is a new device to the bulb, so it has to pair once, even if another computer already did.

1. **Put the bulb in pairing mode:** Hue app → Settings → Voice Assistants → Amazon Alexa (or Google Home) → Make Discoverable. If the bulb isn't in the Hue app, factory-reset it instead.
2. **Close the Hue app**: the bulb accepts only one Bluetooth connection at a time.
3. Tap **Scan for lights**. After about 10 seconds the lights in range appear as cards, with signal bars. Tap yours.
4. **Pairing…** can take up to a minute and a half. When it's done the main screen opens.

The panel remembers the bulb in `data/state.json` and reconnects on its own at every start. To switch bulbs, tap the bulb's name in the top-left corner of the main screen → **Forget**, and pair again. Your saved colors and presets are kept.

If the Pi has more than one Bluetooth adapter (e.g. a USB dongle), the scan listens on all of them and pairing uses whichever heard the bulb best.

To stop the panel, close the window (Alt+F4 in most setups) or press Ctrl+C in the terminal. Over SSH, `pkill -f run.py` stops it.

## 5. Checking Bluetooth by hand (optional)

If pairing from the screen doesn't work, these scripts show what's going on. Stop the panel first (it holds the bulb's connection).

```bash
cd ~/Pi5-Hue-Control
.venv/bin/python scripts/find_lights.py    # every Hue bulb in range, with signal per adapter
.venv/bin/python scripts/test_light.py     # switches the paired bulb off for 3 s and back on
.venv/bin/python scripts/test_light.py AA:BB:CC:DD:EE:FF --adapter hci1   # a specific bulb/adapter
```

Around −60 dBm is a good signal. Below −80 dBm connections often fail.

## 6. Start automatically at boot

Raspberry Pi OS's desktop runs on **labwc**, which runs the commands in `~/.config/labwc/autostart` each time you log in to the desktop.

1. **Log in automatically**, so the panel starts without a keyboard: `sudo raspi-config` → System Options → Boot / Auto Login → **Desktop Autologin**.
2. **Create the autostart file:**
   ```bash
   mkdir -p ~/.config/labwc
   nano ~/.config/labwc/autostart
   ```
   with this line:
   ```sh
   sh -c 'cd ~/Pi5-Hue-Control && mv -f panel.log panel.log.1 2>/dev/null; exec .venv/bin/python -u run.py > panel.log 2>&1' &
   ```
   Piece by piece:
   - `cd ~/Pi5-Hue-Control`: run from the project folder.
   - `mv -f panel.log panel.log.1`: keep the previous run's log as `panel.log.1`, so the log can't grow forever.
   - `-u`: write output straight to the log instead of in delayed chunks.
   - `> panel.log 2>&1`: send all output, including errors, to `panel.log`.
   - The final `&`: run in the background, so the rest of the desktop keeps starting.
3. **Reboot** (`sudo reboot`). The panel should open full screen on its own.

If the taskbar or desktop background disappear after this, your autostart file has replaced the system's default one. For a dedicated panel that's usually what you want. To keep them, copy the lines from `/etc/xdg/labwc/autostart` into your file above the panel line.

## Logs

Everything the server prints goes to `~/Pi5-Hue-Control/panel.log` when autostarted, or to the terminal when you start it by hand. The previous run's log is `panel.log.1`.

```bash
tail -f ~/Pi5-Hue-Control/panel.log         # watch live (Ctrl+C to stop watching)
grep -E "light|ERROR" ~/Pi5-Hue-Control/panel.log   # just bulb events and errors
```

Useful lines to look for:
- `light: Paired with …` / `light: Forgot …`: the pairing screen's actions.
- `light: Connected to …`: the bulb connected.
- `light: Can't reach …: … (retrying in …s)`: it couldn't connect, and why.
- `Unreadable saved.json, moved to saved.json.broken`: the saved slots file was damaged and set aside.

The log also records every request the UI makes, including its two status checks every 3 seconds: about 58,000 lines (roughly 5–6 MB) a day. It's cleared on each restart, so it won't fill the SD card unless the panel runs for months without a reboot.

## Updating

```bash
cd ~/Pi5-Hue-Control
git pull
.venv/bin/pip install -r requirements.txt    # if requirements.txt changed
cd frontend && bun install && bun run build  # if anything in frontend/ changed
```
Then restart the panel (reboot, or `pkill -f run.py` and start it again).

## Troubleshooting

**"Can't reach …" screen**
- The screen shows the reason under the title; `panel.log` has more. Tap **Retry** to try again right away (it also keeps trying on its own).
- Close the Hue app on your phone: it may be holding the bulb's only connection.
- Check the bulb has power (a wall switch turns Bluetooth off too).
- Check the signal (step 5). If it's weak, move the Pi or bulb, or add a USB Bluetooth adapter and pair again.
- After a factory reset of the bulb, tap **Pair a different light** and pair it again (step 4).

**Scan finds nothing**
- The bulb must be in pairing mode (step 4) and powered, and the Hue app closed.
- Check Bluetooth is on (step 1).

**Errors mentioning permissions, `org.bluez` or D-Bus**
Your user probably can't use Bluetooth: add it to the `bluetooth` group (step 1) and log out and back in.

**`pip install` says no matching version of PySide6**
The OS is too old or 32-bit; see [What you need](#what-you-need).

**The window doesn't open: "Could not load the Qt platform plugin"**
Qt is missing a system library. The message names the plugin. For `xcb`, run `sudo apt install libxcb-cursor0`. Run `run.py` from a terminal on the Pi's desktop to see the full error.

**The UI shows old colors or the page is blank**
Rebuild the UI (`cd frontend && bun run build`) and restart the panel.
