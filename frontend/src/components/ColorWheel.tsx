import { type Hs, hsToHex } from "../lib/color";

const HUES = "conic-gradient(#f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)";
const WHITE_CENTER = "radial-gradient(circle closest-side, #fff, rgb(255 255 255 / 0))";

/**
 * Hue runs clockwise from the top; saturation grows from white at the
 * center to full color at the rim. Sized to the largest circle that fits.
 * `value` is null when a white is active (the thumb is hidden then).
 */
export function ColorWheel(props: { value: Hs | null; onChange: (value: Hs) => void }) {
	let wheel: HTMLDivElement | undefined;

	function pick(e: PointerEvent) {
		if (!wheel) return;
		const r = wheel.getBoundingClientRect();
		const dx = e.clientX - (r.left + r.width / 2);
		const dy = e.clientY - (r.top + r.height / 2);
		let h = (Math.atan2(dx, -dy) * 180) / Math.PI;
		if (h < 0) h += 360;
		const s = Math.min(Math.hypot(dx, dy) / (r.width / 2), 1);
		props.onChange({ h, s });
	}

	const rad = () => (props.value!.h * Math.PI) / 180;

	return (
		<div class="grid size-full place-items-center [container-type:size]">
			<div
				ref={(el) => (wheel = el)}
				class="relative cursor-crosshair touch-none rounded-full ring-8 ring-surface-2 ring-offset-4 ring-offset-blue-500/10"
				style={{
					width: "calc(min(100cqw, 100cqh) - 2rem)",
					height: "calc(min(100cqw, 100cqh) - 2rem)",
					background: `${WHITE_CENTER}, ${HUES}`,
					"box-shadow": "0 0 60px rgb(59 130 246 / 0.15)",
				}}
				onPointerDown={(e) => {
					wheel?.setPointerCapture(e.pointerId);
					pick(e);
				}}
				onPointerMove={(e) => {
					if (wheel?.hasPointerCapture(e.pointerId)) pick(e);
				}}
			>
				{props.value && (
					<div
						class="pointer-events-none absolute size-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white shadow-[0_2px_12px_rgb(0_0_0/0.6)]"
						style={{
							left: `${50 + Math.sin(rad()) * props.value!.s * 50}%`,
							top: `${50 - Math.cos(rad()) * props.value!.s * 50}%`,
							background: hsToHex(props.value!),
						}}
					/>
				)}
			</div>
		</div>
	);
}
