import { Repeat, Show } from "solid-js";
import { type Preset, toHex } from "../lib/color";
import { pressable } from "../lib/press";
import { ClearBadge, slotBase, slotEmpty, slotFlash, slotRows } from "./slot";

/**
 * 2×3 scenes of color + brightness. Tap an empty slot to save the current
 * state, tap a filled one to apply it, hold any slot to overwrite it.
 * In edit mode, tapping a filled slot clears it.
 */
export function Presets(props: {
	slots: (Preset | null)[];
	flash: number | null;
	editing: boolean;
	onApply: (preset: Preset) => void;
	onSave: (index: number) => void;
	onClear: (index: number) => void;
}) {
	return (
		<div class={`grid grid-cols-3 gap-[clamp(0.375rem,1.1vh,0.75rem)] ${slotRows}`}>
			<Repeat count={props.slots.length}>
				{(i) => {
					const slot = () => props.slots[i];
					const press = pressable(
						() => {
							const p = slot();
							if (props.editing) {
								if (p) props.onClear(i);
							} else if (p) props.onApply(p);
							else props.onSave(i);
						},
						() => {
							if (!props.editing) props.onSave(i);
						},
					);
					return (
						<button
							type="button"
							aria-label={
								slot()
									? props.editing
										? `Clear preset ${i + 1}`
										: `Apply preset ${i + 1}`
									: `Save preset ${i + 1}`
							}
							disabled={props.editing && !slot()}
							{...press}
							class={[
								slotBase,
								"flex items-center overflow-hidden px-4 active:scale-[0.97] disabled:opacity-40",
								slot() ? "border-blue-300/15 bg-surface-2 pb-2.5" : `justify-center ${slotEmpty}`,
								props.editing && slot() && "ring-1 ring-red-300/40",
								props.flash === i && slotFlash,
							]}
						>
							<Show
								when={slot()}
								fallback={
									<span class="text-sm text-blue-300/35 group-hover:text-blue-300/60">
										+ Save preset
									</span>
								}
							>
								{(p) => (
									<>
										{/* Color wash behind the content */}
										<span
											class="pointer-events-none absolute inset-0"
											style={{
												background: `linear-gradient(110deg, color-mix(in srgb, ${toHex(p())} 30%, transparent), transparent 80%)`,
											}}
										/>
										<span
											class="relative size-[clamp(1.25rem,3.2vh,1.75rem)] shrink-0 rounded-full border-2 border-white/70"
											style={{ background: toHex(p()), "box-shadow": `0 0 14px ${toHex(p())}` }}
										/>
										<span class="relative ml-3 text-[clamp(0.95rem,2.2vh,1.25rem)] font-light text-blue-50 tabular-nums">
											{p().brightness}%
										</span>
										{/* Brightness gauge along the bottom edge */}
										<span class="pointer-events-none absolute inset-x-3 bottom-[clamp(0.3rem,0.8vh,0.5rem)] h-1 overflow-hidden rounded-full bg-white/10">
											<span
												class="block h-full rounded-full bg-blue-200/70"
												style={{ width: `${p().brightness}%` }}
											/>
										</span>
										{props.editing && <ClearBadge />}
									</>
								)}
							</Show>
						</button>
					);
				}}
			</Repeat>
		</div>
	);
}
