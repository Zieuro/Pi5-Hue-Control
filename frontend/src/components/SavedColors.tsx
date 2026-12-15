import { Repeat } from "solid-js";
import { type LightColor, toHex } from "../lib/color";
import { pressable } from "../lib/press";
import { ClearBadge, slotBase, slotEmpty, slotFlash, slotRows } from "./slot";

/**
 * 2×6 swatches. Tap an empty slot to save the current color, tap a filled
 * one to apply it, hold any slot to overwrite it with the current color.
 * In edit mode, tapping a filled slot clears it.
 */
export function SavedColors(props: {
	slots: (LightColor | null)[];
	flash: number | null;
	editing: boolean;
	onApply: (color: LightColor) => void;
	onSave: (index: number) => void;
	onClear: (index: number) => void;
}) {
	return (
		<div class={`grid grid-cols-6 gap-[clamp(0.375rem,1.1vh,0.75rem)] ${slotRows}`}>
			<Repeat count={props.slots.length}>
				{(i) => {
					const slot = () => props.slots[i];
					const press = pressable(
						() => {
							const c = slot();
							if (props.editing) {
								if (c) props.onClear(i);
							} else if (c) props.onApply(c);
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
										? `Clear saved color ${i + 1}`
										: `Apply saved color ${i + 1}`
									: `Save color to slot ${i + 1}`
							}
							disabled={props.editing && !slot()}
							{...press}
							class={[
								slotBase,
								"grid place-items-center active:scale-95 disabled:opacity-40",
								slot() ? "border-white/10 shadow-lg shadow-black/40" : slotEmpty,
								props.editing && slot() && "ring-1 ring-red-300/40",
								props.flash === i && slotFlash,
							]}
							style={{ background: slot() ? toHex(slot()!) : undefined }}
						>
							{slot() ? (
								props.editing && <ClearBadge />
							) : (
								<span class="text-2xl leading-none font-light text-blue-300/30 group-hover:text-blue-300/60">
									+
								</span>
							)}
						</button>
					);
				}}
			</Repeat>
		</div>
	);
}
