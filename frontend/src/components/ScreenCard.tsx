import type { JSX } from "@solidjs/web";

/** Shared button styles for the full-screen pairing and status screens. Tall for touch. */
export const primaryButton =
	"inline-flex h-16 items-center justify-center gap-3 rounded-2xl bg-blue-500 px-10 text-lg font-semibold text-white shadow-lg shadow-blue-950/50 transition outline-none hover:bg-blue-400 focus-visible:ring-4 focus-visible:ring-blue-300/60 active:scale-[0.98] disabled:opacity-50";
export const secondaryButton =
	"inline-flex h-16 items-center justify-center gap-3 rounded-2xl border border-blue-400/25 px-8 text-lg text-blue-100/80 transition outline-none hover:border-blue-400/50 hover:bg-white/5 focus-visible:ring-4 focus-visible:ring-blue-300/60 active:scale-[0.98] disabled:opacity-50";

/** A centered card filling the screen, for everything that isn't the main controls. */
export function ScreenCard(props: { children: JSX.Element }) {
	return (
		<main class="grid h-full place-items-center p-[clamp(0.75rem,3vh,2rem)]">
			{/* The card and its contents are named separately for screen transitions
			    (see index.css): the card's box grows or shrinks to its new size while
			    the old contents fade out and the new ones fade in. */}
			<section class="flex max-h-full w-full max-w-3xl flex-col overflow-y-auto rounded-3xl border border-blue-400/10 bg-surface/80 p-[clamp(1.25rem,4vh,2.5rem)] shadow-2xl shadow-black/40 [view-transition-name:screen-card]">
				<div class="flex flex-col [view-transition-name:screen-content] [view-transition-group:nearest]">{props.children}</div>
			</section>
		</main>
	);
}

/** A round badge with an icon, shown at the top of a screen. */
export function ScreenIcon(props: { tone?: "blue" | "amber"; children: JSX.Element }) {
	return (
		<div
			class={[
				"grid size-16 shrink-0 place-items-center rounded-full border",
				props.tone === "amber"
					? "border-amber-300/30 bg-amber-400/10 text-amber-300"
					: "border-blue-300/30 bg-blue-500/10 text-blue-300",
			]}
		>
			{props.children}
		</div>
	);
}

/** A spinning ring, for waiting states. */
export function Spinner(props: { class?: string }) {
	return (
		<span
			role="presentation"
			class={`inline-block animate-spin rounded-full border-4 border-blue-400/20 border-t-blue-400 ${props.class ?? "size-16"}`}
		/>
	);
}

export function BulbIcon(props: { class?: string }) {
	return (
		<svg
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="1.75"
			stroke-linecap="round"
			stroke-linejoin="round"
			class={props.class ?? "size-8"}
		>
			<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
			<path d="M9 18h6" />
			<path d="M10 22h4" />
		</svg>
	);
}

export function WarningIcon(props: { class?: string }) {
	return (
		<svg
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
			class={props.class ?? "size-8"}
		>
			<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
			<path d="M12 9v4M12 17h.01" />
		</svg>
	);
}
