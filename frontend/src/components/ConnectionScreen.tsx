import { createSignal } from "solid-js";
import {
	primaryButton,
	ScreenCard,
	ScreenIcon,
	secondaryButton,
	Spinner,
	WarningIcon,
} from "./ScreenCard";

/**
 * Shown while the paired light isn't connected: a spinner while connecting,
 * or what went wrong plus Retry / Pair a different light when unreachable.
 */
export function ConnectionScreen(props: {
	status: "connecting" | "unreachable";
	/** The light's name, or null if not known yet. */
	name: string | null;
	/** Why it's unreachable, from the server. */
	problem: string | null;
	onRetry: () => Promise<void>;
	onPairDifferent: () => void;
}) {
	const [retrying, setRetrying] = createSignal(false);
	const lightName = () => props.name ?? "your light";

	async function retry() {
		setRetrying(true);
		await props.onRetry();
		setRetrying(false);
	}

	return (
		<ScreenCard>
			{props.status === "connecting" ? (
				<div class="flex flex-col items-center py-8 text-center">
					<Spinner class="size-20" />
					<h1 class="mt-6 text-2xl font-light text-blue-50">Connecting to {lightName()}…</h1>
					<p class="mt-2 text-blue-100/60">This usually takes a few seconds.</p>
				</div>
			) : (
				<>
					<header class="flex items-center gap-5">
						<ScreenIcon tone="amber">
							<WarningIcon />
						</ScreenIcon>
						<div class="min-w-0">
							<h1 class="text-2xl font-light text-blue-50">Can't reach {lightName()}</h1>
							{props.problem && <p class="mt-1 text-blue-100/60">{props.problem}</p>}
						</div>
					</header>
					<ul class="mt-6 flex flex-col gap-2 text-lg text-blue-100/80">
						<li>• Is the light switched on, including at the wall?</li>
						<li>• Is the Hue app open on a phone nearby? Close it.</li>
						<li>• The panel keeps trying in the background.</li>
					</ul>
					<div class="mt-8 flex flex-wrap items-center gap-4">
						<button
							type="button"
							class={primaryButton}
							disabled={retrying()}
							onClick={retry}
						>
							Retry
						</button>
						<button type="button" class={secondaryButton} onClick={props.onPairDifferent}>
							Pair a different light
						</button>
					</div>
				</>
			)}
		</ScreenCard>
	);
}
