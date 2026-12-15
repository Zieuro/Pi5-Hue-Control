import { CT_COOL, CT_WARM, ctToHex, WHITE_GRADIENT } from "../lib/color";

/**
 * A horizontal strip of whites, cool on the left to warm on the right.
 * `value` is the selected temperature in mireds, or null when a wheel
 * color is active (the thumb is hidden then).
 */
export function WhiteBar(props: { value: number | null; onChange: (mireds: number) => void }) {
	let bar: HTMLDivElement | undefined;

	function pick(e: PointerEvent) {
		if (!bar) return;
		const r = bar.getBoundingClientRect();
		const t = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1);
		props.onChange(Math.round(CT_COOL + t * (CT_WARM - CT_COOL)));
	}

	const pos = () => ((props.value! - CT_COOL) / (CT_WARM - CT_COOL)) * 100;

	return (
		<div class="flex items-center gap-3">
			<span class="w-9 text-right text-[0.65rem] font-semibold tracking-widest text-blue-200/50 uppercase">
				Cool
			</span>
			<div
				ref={(el) => (bar = el)}
				role="slider"
				aria-label="White temperature"
				aria-valuemin={CT_COOL}
				aria-valuemax={CT_WARM}
				aria-valuenow={props.value ?? undefined}
				class="relative h-[clamp(2.25rem,4.5vh,3.25rem)] flex-1 cursor-pointer touch-none rounded-full ring-1 ring-white/10"
				style={{ background: WHITE_GRADIENT, "box-shadow": "0 0 30px rgb(255 240 220 / 0.08)" }}
				onPointerDown={(e) => {
					bar?.setPointerCapture(e.pointerId);
					pick(e);
				}}
				onPointerMove={(e) => {
					if (bar?.hasPointerCapture(e.pointerId)) pick(e);
				}}
			>
				{props.value !== null && (
					<div
						class="pointer-events-none absolute top-1/2 h-[calc(100%+0.75rem)] w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_2px_12px_rgb(0_0_0/0.6)]"
						style={{ left: `${pos()}%`, background: ctToHex(props.value) }}
					/>
				)}
			</div>
			<span class="w-9 text-[0.65rem] font-semibold tracking-widest text-blue-200/50 uppercase">
				Warm
			</span>
		</div>
	);
}
