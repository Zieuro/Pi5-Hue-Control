import { Slider } from "@kobalte/core/slider";

/**
 * A tall vertical pill: drag anywhere on it to set brightness (1–100).
 * The fill is tinted with the light's current color (`color`, as #rrggbb).
 */
export function BrightnessSlider(props: {
	value: number;
	on: boolean;
	color: string;
	onChange: (value: number) => void;
}) {
	return (
		<Slider
			orientation="vertical"
			minValue={1}
			maxValue={100}
			value={[props.value]}
			onChange={(v) => props.onChange(v[0])}
			getValueLabel={(p) => `${p.values[0]}%`}
			class="flex h-[72vh] flex-col items-center gap-4"
		>
			<Slider.Label class="text-xs font-semibold tracking-[0.2em] text-blue-200/60 uppercase">
				Brightness
			</Slider.Label>
			<Slider.Track class="relative w-[min(9vw,7rem)] flex-1 cursor-pointer touch-none overflow-hidden rounded-[2.5rem] border border-blue-400/10 bg-surface shadow-[inset_0_2px_20px_rgb(0_0_0/0.5)] has-focus-visible:ring-4 has-focus-visible:ring-blue-400/60">
				{/*
				 * The gradient spans the whole bar, and clip-path shows only the part
				 * below the current level. So the dark end always sits at the bottom
				 * behind the sun icon, and low brightness shows the darker colors.
				 * (Used instead of Slider.Fill, which would squeeze the gradient into
				 * the filled part.)
				 */}
				<div
					class={`brightness-fill pointer-events-none absolute inset-0 ${props.on ? "" : "opacity-35 saturate-50"}`}
					style={{
						"--fill-color": props.color,
						// Same scale as the slider: 1 = empty, 100 = full.
						"clip-path": `inset(${100 - ((props.value - 1) / 99) * 100}% 0 0 0)`,
					}}
				/>
				<Slider.Thumb class="absolute inset-x-0 h-12 outline-none">
					<Slider.Input />
				</Slider.Thumb>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					class="pointer-events-none absolute bottom-5 left-1/2 size-7 -translate-x-1/2 text-white/90 drop-shadow-[0_1px_3px_rgb(0_0_0/0.7)]"
				>
					<circle cx="12" cy="12" r="4" />
					<path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
				</svg>
			</Slider.Track>
			<Slider.ValueLabel class="text-2xl font-light text-blue-100 tabular-nums" />
		</Slider>
	);
}
