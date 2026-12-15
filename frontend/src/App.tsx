import { createEffect, createSignal } from "solid-js";
import { BrightnessSlider } from "./components/BrightnessSlider";
import { ColorWheel } from "./components/ColorWheel";
import { Panel } from "./components/Panel";
import { PowerButton } from "./components/PowerButton";
import { Presets } from "./components/Presets";
import { SavedColors } from "./components/SavedColors";
import { WhiteBar } from "./components/WhiteBar";
import { sendBrightness, sendColor, sendPower, sendTemperature } from "./lib/api";
import {
	colorOf,
	describe,
	hsToHex,
	isWhite,
	type LightColor,
	type Preset,
	toHex,
} from "./lib/color";

const STORAGE_KEY = "light-panel:v1";

type Saved = {
	color: LightColor;
	brightness: number;
	colors: (LightColor | null)[];
	presets: (Preset | null)[];
};

function load(): Saved {
	const fallback: Saved = {
		color: { h: 215, s: 0.6 },
		brightness: 80,
		colors: Array(12).fill(null),
		presets: Array(6).fill(null),
	};
	try {
		return { ...fallback, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") };
	} catch {
		return fallback;
	}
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
	const [colors, setColors] = createSignal(initial.colors);
	const [presets, setPresets] = createSignal(initial.presets);
	const [editingColors, setEditingColors] = createSignal(false);
	const [editingPresets, setEditingPresets] = createSignal(false);
	const [colorFlash, flashColor] = createFlash();
	const [presetFlash, flashPreset] = createFlash();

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
		() => ({ color: color(), brightness: brightness(), colors: colors(), presets: presets() }),
		(state) => localStorage.setItem(STORAGE_KEY, JSON.stringify(state)),
	);

	async function setPower(on: boolean) {
		if (await sendPower(on)) setIsOn(on);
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

	return (
		<main class="flex h-full gap-[clamp(0.625rem,1.8vh,1.25rem)] p-[clamp(0.625rem,1.8vh,1.25rem)]">
			{/* Left half: power + brightness */}
			<section class="flex flex-1 items-center justify-center gap-[6vw] rounded-3xl border border-blue-400/10 bg-surface/50">
				<PowerButton
					on={isOn()}
					color={toHex(color())}
					brightness={brightness()}
					onToggle={() => setPower(!isOn())}
				/>
				<BrightnessSlider value={brightness()} on={isOn()} onChange={setBrightness} />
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
