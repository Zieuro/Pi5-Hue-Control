import { createEffect, createSignal, Match, onCleanup, Switch, untrack } from "solid-js";
import { BrightnessSlider } from "./components/BrightnessSlider";
import { ColorWheel } from "./components/ColorWheel";
import { ConnectionScreen } from "./components/ConnectionScreen";
import { ForgetLightButton } from "./components/ForgetLightButton";
import { PairingScreen } from "./components/PairingScreen";
import { Panel } from "./components/Panel";
import { PowerButton } from "./components/PowerButton";
import { Presets } from "./components/Presets";
import { SavedColors } from "./components/SavedColors";
import { WhiteBar } from "./components/WhiteBar";
import {
	fetchLight,
	fetchSaved,
	forgetLight,
	type LightState,
	putSaved,
	retryLight,
	type SavedSlots,
	sendBrightness,
	sendColor,
	sendPower,
	sendTemperature,
} from "./lib/api";
import {
	colorOf,
	describe,
	hexToHs,
	hsToHex,
	isWhite,
	type LightColor,
	type Preset,
	toHex,
} from "./lib/color";
import { withTransition } from "./lib/transition";

/** This screen's last color and brightness, shown until the bulb reports in. */
const STORAGE_KEY = "light-panel:v2";
/** Older format that also held saved slots; read once to move them to the server. */
const LEGACY_KEY = "light-panel:v1";

/** How often to ask the server about the light (and saved slots), in ms. */
const POLL_MS = 3000;

type Local = { color: LightColor; brightness: number };

const EMPTY_SLOTS: SavedSlots = { colors: Array(12).fill(null), presets: Array(6).fill(null) };

function readStorage(key: string): Record<string, unknown> {
	try {
		return JSON.parse(localStorage.getItem(key) ?? "{}");
	} catch {
		return {};
	}
}

function load(): Local {
	// Fall back to the old key's color/brightness, so upgrading doesn't reset them.
	return {
		color: { h: 215, s: 0.6 },
		brightness: 80,
		...(readStorage(LEGACY_KEY) as Partial<Local>),
		...(readStorage(STORAGE_KEY) as Partial<Local>),
	};
}

const isEmpty = (s: SavedSlots) => [...s.colors, ...s.presets].every((slot) => !slot);

/** Slots this browser saved locally before they moved to the server, if any. */
function legacySlots(): SavedSlots | null {
	const old = readStorage(LEGACY_KEY) as Partial<SavedSlots>;
	const colors = old.colors ?? EMPTY_SLOTS.colors;
	const presets = old.presets ?? EMPTY_SLOTS.presets;
	const slots = { colors, presets };
	return isEmpty(slots) ? null : slots;
}


/** Briefly highlights the slot that was just saved to. */
function createFlash() {
	const [index, setIndex] = createSignal<number | null>(null);
	let timer: ReturnType<typeof setTimeout> | undefined;
	return [
		index,
		(i: number) => {
			clearTimeout(timer);
			setIndex(i);
			timer = setTimeout(() => setIndex(null), 500);
		},
	] as const;
}

/** Header button that switches a grid between using and clearing slots. */
function EditToggle(props: { editing: boolean; onToggle: () => void }) {
	return (
		<span class="flex items-center gap-3">
			<span>{props.editing ? "Tap a slot to clear it" : "Hold to overwrite"}</span>
			<button
				type="button"
				onClick={props.onToggle}
				class={[
					"rounded-full border px-3 py-1 text-xs font-semibold tracking-wider uppercase transition-colors outline-none focus-visible:ring-2 focus-visible:ring-blue-400",
					props.editing
						? "border-blue-300/40 bg-blue-500 text-white"
						: "border-blue-400/20 text-blue-200/70 hover:border-blue-400/40",
				]}
			>
				{props.editing ? "Done" : "Edit"}
			</button>
		</span>
	);
}

/** Returns `list` with slot `i` replaced by `value`. */
const replaceAt = <T,>(list: (T | null)[], i: number, value: T | null) =>
	list.map((s, j) => (j === i ? value : s));

export default function App() {
	const initial = load();
	const [isOn, setIsOn] = createSignal(false);
	const [brightness, setBrightnessState] = createSignal(initial.brightness);
	const [color, setColorState] = createSignal<LightColor>(initial.color);
	const [colors, setColors] = createSignal(EMPTY_SLOTS.colors);
	const [presets, setPresets] = createSignal(EMPTY_SLOTS.presets);
	const [editingColors, setEditingColors] = createSignal(false);
	const [editingPresets, setEditingPresets] = createSignal(false);
	const [colorFlash, flashColor] = createFlash();
	const [presetFlash, flashPreset] = createFlash();
	// The light's status picks the screen. null = no answer from the server yet.
	const [status, setStatus] = createSignal<LightState["status"] | null>(null);
	const [lightName, setLightName] = createSignal<string | null>(null);
	const [problem, setProblem] = createSignal<string | null>(null);
	// True while pairing a different light from the "Can't reach" screen.
	const [choosingNew, setChoosingNew] = createSignal(false);

	/** The active white in mireds, or null when a wheel color is active. */
	const white = () => {
		const c = color();
		return isWhite(c) ? c.ct : null;
	};
	/** The active wheel color, or null when a white is active. */
	const wheelColor = () => {
		const c = color();
		return isWhite(c) ? null : c;
	};

	createEffect(
		() => ({ color: color(), brightness: brightness() }),
		(state) => localStorage.setItem(STORAGE_KEY, JSON.stringify(state)),
	);

	// ---- Saved slots, kept on the server --------------------------------
	// Nothing is saved until the first load has finished, so the empty slots
	// shown at startup can never overwrite the server's copy.
	let slotsLoaded = false;
	/** JSON of the slots the server has, to skip saves and loads that change nothing. */
	let serverSlots = "";
	/** Saves in flight. While > 0, polls don't load (they'd show the old slots). */
	let saving = 0;

	function showSlots(s: SavedSlots) {
		setColors(s.colors);
		setPresets(s.presets);
	}

	/** Loads slots from the server: at startup, then on each poll to pick up other screens' changes. */
	async function loadSlots() {
		let s = await fetchSaved();
		if (!s || saving > 0) return;

		// First load only: move slots from this browser's old localStorage.
		if (!slotsLoaded) {
			const legacy = legacySlots();
			if (legacy && isEmpty(s) && (await putSaved(legacy))) s = legacy;
			if (!legacy || !isEmpty(s)) localStorage.removeItem(LEGACY_KEY);
		}

		const json = JSON.stringify(s);
		if (json !== serverSlots) {
			serverSlots = json;
			showSlots(s);
		}
		slotsLoaded = true;
	}

	/** Sends the slots to the server, unless it already has exactly these. */
	async function saveSlots(slots: SavedSlots) {
		const json = JSON.stringify(slots);
		if (!slotsLoaded || json === serverSlots) return;
		serverSlots = json;
		saving++;
		const ok = await putSaved(slots);
		saving--;
		// On failure, forget what the server has, so the next poll reloads it.
		if (!ok) serverSlots = "";
	}

	// Save whenever a slot changes.
	createEffect(
		() => ({ colors: colors(), presets: presets() }),
		(slots) => {
			saveSlots(slots);
		},
	);

	/** Copies the bulb's real state into the UI, without sending anything back. */
	function applyLightState(s: LightState) {
		if (s.on !== null) setIsOn(s.on);
		if (s.brightness !== null) setBrightnessState(s.brightness);
		if (s.color && "mireds" in s.color) setColorState({ ct: s.color.mireds });
		else if (s.color) setColorState(hexToHs(s.color.hex));
	}

	// Only "just connected" matters below, so track the last answer here
	// rather than reading the `status` signal (which updates a moment later).
	let wasConnected = false;

	/** Takes a state from the server: picks the screen, and loads the light's settings on connect. */
	function applyStatus(s: LightState | null) {
		if (!s) {
			wasConnected = false;
			setStatus("unreachable");
			setProblem("The panel's server isn't responding.");
			return;
		}
		// Take the light's state when it (re)connects: on startup, after pairing,
		// and after a dropout. Not on every poll, or it would fight you mid-drag.
		const isConnected = s.status === "connected";
		if (isConnected && !wasConnected) applyLightState(s);
		wasConnected = isConnected;
		setStatus(s.status);
		setLightName(s.name);
		setProblem(s.problem);
	}

	/** Asks the server about the light (and saved slots). Runs every few seconds. */
	async function refresh() {
		loadSlots();
		applyStatus(await fetchLight());
	}

	async function retry() {
		const result = await retryLight();
		if (result.ok) applyStatus(result.data);
		else await refresh();
	}

	async function forget() {
		const result = await forgetLight();
		if (result.ok) applyStatus(result.data);
		else await refresh();
	}

	refresh();
	const poll = setInterval(refresh, POLL_MS);
	onCleanup(() => clearInterval(poll));

	async function setPower(on: boolean) {
		if (await sendPower(on)) setIsOn(on);
		// A failed command often means the bulb just dropped: check right away
		// instead of waiting for the next poll.
		else refresh();
	}

	function setBrightness(level: number) {
		setBrightnessState(level);
		sendBrightness(level);
	}

	function setColor(c: LightColor) {
		const next = colorOf(c);
		setColorState(next);
		if (isWhite(next)) sendTemperature(next.ct);
		else sendColor(hsToHex(next));
	}

	function applyPreset(p: Preset) {
		setColor(p);
		setBrightness(p.brightness);
		if (!isOn()) setPower(true);
	}

	// ---- Which screen to show ------------------------------------------
	// `wanted` is the screen that matches the light's status right now;
	// `screen` follows it, but each change runs as an animated transition.
	type Screen = "pairing" | "main" | "connecting" | "unreachable";
	const wanted = (): Screen => {
		if (choosingNew() || status() === "unpaired") return "pairing";
		if (status() === "connected") return "main";
		return status() === "unreachable" ? "unreachable" : "connecting";
	};
	const [screen, setScreen] = createSignal<Screen>(untrack(wanted));
	createEffect(wanted, (next) => {
		if (next !== untrack(screen)) withTransition(() => setScreen(next));
	});

	return (
		<Switch>
			<Match when={screen() === "pairing"}>
				<PairingScreen
					onPaired={(s) => {
						setChoosingNew(false);
						applyStatus(s);
					}}
					onCancel={choosingNew() ? () => setChoosingNew(false) : undefined}
				/>
			</Match>
			<Match when={screen() === "main"}>{mainScreen()}</Match>
			<Match when={true}>
				<ConnectionScreen
					status={screen() === "unreachable" ? "unreachable" : "connecting"}
					name={lightName()}
					problem={problem()}
					onRetry={retry}
					onPairDifferent={() => setChoosingNew(true)}
				/>
			</Match>
		</Switch>
	);

	/** The main controls, shown while the light is connected. */
	function mainScreen() {
		return (
			<main class="flex h-full gap-[clamp(0.625rem,1.8vh,1.25rem)] p-[clamp(0.625rem,1.8vh,1.25rem)] [view-transition-name:main-screen]">
				{/* Left half: power + brightness */}
				<section class="relative flex flex-1 items-center justify-center gap-[6vw] rounded-3xl border border-blue-400/10 bg-surface/50">
					<div class="absolute top-4 left-4 right-4 flex">
						<ForgetLightButton name={lightName()} onForget={forget} />
					</div>
					<PowerButton
						on={isOn()}
						color={toHex(color())}
						brightness={brightness()}
						onToggle={() => setPower(!isOn())}
					/>
					<BrightnessSlider
						value={brightness()}
						on={isOn()}
						color={toHex(color())}
						onChange={setBrightness}
					/>
				</section>

				{/* Right half: whites + wheel, saved colors, presets */}
				<div class="flex min-w-0 flex-1 flex-col gap-[clamp(0.625rem,1.8vh,1.25rem)]">
					<Panel
						title="Color"
						class="flex-1"
						aside={
							<span class="flex items-center gap-2 font-mono text-blue-100/60 uppercase">
								<span
									class="size-3 rounded-full border border-white/30"
									style={{ background: toHex(color()) }}
								/>
								{describe(color())}
							</span>
						}
					>
						<div class="flex h-full flex-col gap-[clamp(0.5rem,1.5vh,1rem)]">
							<WhiteBar
								value={white()}
								onChange={(ct) => setColor({ ct })}
							/>
							<div class="min-h-0 flex-1">
								<ColorWheel
									value={wheelColor()}
									onChange={setColor}
								/>
							</div>
						</div>
					</Panel>

					<Panel
						title="Saved colors"
						class="shrink-0"
						aside={
							<EditToggle
								editing={editingColors()}
								onToggle={() => setEditingColors(!editingColors())}
							/>
						}
					>
						<SavedColors
							slots={colors()}
							flash={colorFlash()}
							editing={editingColors()}
							onApply={setColor}
							onSave={(i) => {
								setColors((prev) => replaceAt(prev, i, color()));
								flashColor(i);
							}}
							onClear={(i) => setColors((prev) => replaceAt(prev, i, null))}
						/>
					</Panel>

					<Panel
						title="Presets"
						class="shrink-0"
						aside={
							<EditToggle
								editing={editingPresets()}
								onToggle={() => setEditingPresets(!editingPresets())}
							/>
						}
					>
						<Presets
							slots={presets()}
							flash={presetFlash()}
							editing={editingPresets()}
							onApply={applyPreset}
							onSave={(i) => {
								const p: Preset = { ...color(), brightness: brightness() };
								setPresets((prev) => replaceAt(prev, i, p));
								flashPreset(i);
							}}
							onClear={(i) => setPresets((prev) => replaceAt(prev, i, null))}
						/>
					</Panel>
				</div>
			</main>
		);
	}
}
