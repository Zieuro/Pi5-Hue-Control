/** The × shown on filled slots in edit mode. */
export function ClearBadge() {
	return (
		<span class="pointer-events-none absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-slate-950/80 text-red-300 ring-1 ring-red-300/40">
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" class="size-3">
				<path d="M6 6l12 12M18 6L6 18" />
			</svg>
		</span>
	);
}

/** Shared slot classes for both grids. */
export const slotBase =
	"group relative min-h-0 rounded-[clamp(0.75rem,1.6vh,1rem)] border transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-blue-400";
export const slotEmpty =
	"border-dashed border-blue-400/20 bg-surface-2/40 hover:border-blue-400/40";
export const slotFlash = "ring-2 ring-blue-300 ring-offset-2 ring-offset-surface";

/** Two rows that stay tall enough to tap on short screens. */
export const slotRows = "grid-rows-[repeat(2,clamp(2.25rem,6.5vh,4.5rem))]";
