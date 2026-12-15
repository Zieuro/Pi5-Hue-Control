import type { JSX } from "@solidjs/web";
import { createSignal, For, Match, Switch } from "solid-js";
import { type FoundLight, type LightState, pairLight, scanLights } from "../lib/api";
import { withTransition } from "../lib/transition";
import {
	BulbIcon,
	primaryButton,
	ScreenCard,
	ScreenIcon,
	secondaryButton,
	Spinner,
	WarningIcon,
} from "./ScreenCard";

/** Where the pairing flow is. Each step is one view below. */
type Step =
	| { kind: "intro" }
	| { kind: "scanning" }
	| { kind: "results"; lights: FoundLight[] }
	| { kind: "empty" }
	| { kind: "scanFailed"; error: string }
	| { kind: "pairing"; light: FoundLight }
	| { kind: "pairFailed"; light: FoundLight; error: string };

/**
 * Finds and pairs a Hue light: instructions, scan, pick a light, pair.
 * `onPaired` gets the server's new state once pairing worked. `onCancel`, if
 * given, shows a Cancel button (used when pairing a different light).
 */
export function PairingScreen(props: {
	onPaired: (state: LightState) => void;
	onCancel?: () => void;
}) {
	const [step, setStepNow] = createSignal<Step>({ kind: "intro" });
	/** Moves to another step, with an animated transition. */
	const setStep = (next: Step) => withTransition(() => setStepNow(next));

	/** An accessor that returns the current step if it is `kind`, else undefined. */
	const stepOf =
		<K extends Step["kind"]>(kind: K) =>
		() => {
			const s = step();
			return s.kind === kind ? (s as Extract<Step, { kind: K }>) : undefined;
		};
	const results = stepOf("results");
	const scanFailed = stepOf("scanFailed");
	const pairing = stepOf("pairing");
	const pairFailed = stepOf("pairFailed");

	async function scan() {
		setStep({ kind: "scanning" });
		const result = await scanLights();
		if (!result.ok) setStep({ kind: "scanFailed", error: result.error });
		else if (result.data.length === 0) setStep({ kind: "empty" });
		else setStep({ kind: "results", lights: result.data });
	}

	async function pair(light: FoundLight) {
		setStep({ kind: "pairing", light });
		const result = await pairLight(light.address);
		if (result.ok) props.onPaired(result.data);
		else setStep({ kind: "pairFailed", light, error: result.error });
	}

	const cancelButton = () =>
		props.onCancel && (
			<button type="button" class={secondaryButton} onClick={props.onCancel}>
				Cancel
			</button>
		);

	return (
		<ScreenCard>
			<Switch>
				<Match when={step().kind === "intro"}>
					<Header icon={<BulbIcon />} title="Pair your Hue light">
						Get the light ready, then scan.
					</Header>
					<ol class="mt-6 flex flex-col gap-3">
						<Instruction n={1}>
							<b class="font-semibold text-blue-50">Switch the light on</b>, including any
							wall switch.
						</Instruction>
						<Instruction n={2}>
							<b class="font-semibold text-blue-50">Put it in pairing mode:</b> in the Hue
							app, open Settings → Voice Assistants → Amazon Alexa or Google Home → Make
							Discoverable. If the light isn't in the Hue app, factory-reset it instead.
						</Instruction>
						<Instruction n={3}>
							<b class="font-semibold text-blue-50">Close the Hue app.</b> The light takes
							one Bluetooth connection at a time.
						</Instruction>
					</ol>
					<Actions>
						<button type="button" class={primaryButton} onClick={scan}>
							Scan for lights
						</button>
						{cancelButton()}
					</Actions>
				</Match>

				<Match when={step().kind === "scanning"}>
					<div class="flex flex-col items-center py-6 text-center">
						<div class="relative grid size-28 place-items-center">
							<span class="absolute inset-0 animate-ping rounded-full bg-blue-500/20" />
							<span class="absolute inset-4 rounded-full bg-blue-500/15" />
							<BulbIcon class="relative size-12 text-blue-300" />
						</div>
						<h1 class="mt-6 text-2xl font-light text-blue-50">Looking for lights…</h1>
						<p class="mt-2 text-blue-100/60">This takes about 10 seconds.</p>
						<div class="mt-6 h-2 w-full max-w-sm overflow-hidden rounded-full bg-white/10">
							<div class="scan-progress h-full rounded-full bg-blue-400" />
						</div>
					</div>
				</Match>

				<Match when={results()}>
					{(s) => (
						<>
							<Header icon={<BulbIcon />} title="Tap your light">
								{s().lights.length === 1
									? "Found 1 light."
									: `Found ${s().lights.length} lights, strongest signal first.`}
							</Header>
							<div
								class={[
									"mt-6 grid gap-3",
									s().lights.length > 1 ? "grid-cols-2" : "grid-cols-1",
								]}
							>
								<For each={s().lights}>
									{(light) => <LightCard light={light} onClick={() => pair(light)} />}
								</For>
							</div>
							<Actions>
								<button type="button" class={secondaryButton} onClick={scan}>
									Scan again
								</button>
								{cancelButton()}
							</Actions>
						</>
					)}
				</Match>

				<Match when={step().kind === "empty"}>
					<Header icon={<WarningIcon />} tone="amber" title="No lights found">
						Check these, then scan again:
					</Header>
					<ul class="mt-6 flex flex-col gap-2 text-lg text-blue-100/80">
						<Check>The light is switched on, including at the wall.</Check>
						<Check>
							It's in pairing mode (Hue app → Settings → Voice Assistants → Alexa or Google
							→ Make Discoverable). This only lasts a few minutes.
						</Check>
						<Check>The Hue app is closed on your phone.</Check>
						<Check>The light is in the same room as the panel.</Check>
					</ul>
					<Actions>
						<button type="button" class={primaryButton} onClick={scan}>
							Scan again
						</button>
						{cancelButton()}
					</Actions>
				</Match>

				<Match when={scanFailed()}>
					{(s) => (
						<>
							<Header icon={<WarningIcon />} tone="amber" title="Couldn't scan">
								{s().error}
							</Header>
							<Actions>
								<button type="button" class={primaryButton} onClick={scan}>
									Try again
								</button>
								{cancelButton()}
							</Actions>
						</>
					)}
				</Match>

				<Match when={pairing()}>
					{(s) => (
						<div class="flex flex-col items-center py-6 text-center">
							<Spinner class="size-20" />
							<h1 class="mt-6 text-2xl font-light text-blue-50">
								Pairing with {s().light.name}…
							</h1>
							<p class="mt-2 max-w-md text-blue-100/60">
								This can take up to a minute. Keep the light switched on.
							</p>
						</div>
					)}
				</Match>

				<Match when={pairFailed()}>
					{(s) => (
						<>
							<Header
								icon={<WarningIcon />}
								tone="amber"
								title={`Couldn't pair with ${s().light.name}`}
							>
								{s().error}
							</Header>
							<Actions>
								<button
									type="button"
									class={primaryButton}
									onClick={() => pair(s().light)}
								>
									Try again
								</button>
								<button type="button" class={secondaryButton} onClick={scan}>
									Scan again
								</button>
								{cancelButton()}
							</Actions>
						</>
					)}
				</Match>
			</Switch>
		</ScreenCard>
	);
}

function Header(props: {
	icon: JSX.Element;
	tone?: "blue" | "amber";
	title: string;
	children: JSX.Element;
}) {
	return (
		<header class="flex items-center gap-5">
			<ScreenIcon tone={props.tone}>{props.icon}</ScreenIcon>
			<div class="min-w-0">
				<h1 class="text-2xl font-light text-blue-50">{props.title}</h1>
				<p class="mt-1 text-blue-100/60">{props.children}</p>
			</div>
		</header>
	);
}

function Instruction(props: { n: number; children: JSX.Element }) {
	return (
		<li class="flex gap-4 rounded-2xl bg-surface-2/60 p-4 text-blue-100/75">
			<span class="grid size-8 shrink-0 place-items-center rounded-full bg-blue-500/20 font-semibold text-blue-200">
				{props.n}
			</span>
			<span class="leading-snug">{props.children}</span>
		</li>
	);
}

function Check(props: { children: JSX.Element }) {
	return (
		<li class="flex gap-3">
			<span class="mt-0.5 text-blue-300">•</span>
			<span class="leading-snug">{props.children}</span>
		</li>
	);
}

function Actions(props: { children: JSX.Element }) {
	return <div class="mt-8 flex flex-wrap items-center gap-4">{props.children}</div>;
}

/** A large tappable card for one found light, with a signal-strength meter. */
function LightCard(props: { light: FoundLight; onClick: () => void }) {
	// 4 bars at about -60 dBm or better, down to 1 bar below -80.
	const bars = () => {
		const s = props.light.signal;
		return s >= -60 ? 4 : s >= -70 ? 3 : s >= -80 ? 2 : 1;
	};
	const weak = () => props.light.signal < -80;

	return (
		<button
			type="button"
			onClick={props.onClick}
			class="flex min-h-24 items-center gap-4 rounded-2xl border border-blue-300/15 bg-surface-2 px-5 py-4 text-left transition outline-none hover:border-blue-300/40 focus-visible:ring-4 focus-visible:ring-blue-300/60 active:scale-[0.98]"
		>
			<span class="grid size-12 shrink-0 place-items-center rounded-full bg-blue-500/15 text-blue-300">
				<BulbIcon class="size-7" />
			</span>
			<span class="min-w-0 flex-1">
				<span class="block truncate text-xl text-blue-50">{props.light.name}</span>
				<span class="block font-mono text-xs text-blue-100/40">{props.light.address}</span>
				{weak() && <span class="block text-sm text-amber-300/90">Weak signal: move closer</span>}
			</span>
			<span class="flex items-end gap-1" title={`${props.light.signal} dBm`}>
				<For each={[1, 2, 3, 4]}>
					{(n) => (
						<span
							class={["w-1.5 rounded-sm", n <= bars() ? "bg-blue-300" : "bg-white/15"]}
							style={{ height: `${n * 6}px` }}
						/>
					)}
				</For>
			</span>
		</button>
	);
}
