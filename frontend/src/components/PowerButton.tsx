/** The big round on/off button. Glows in the light's color while on. */
export function PowerButton(props: {
	on: boolean;
	color: string;
	brightness: number;
	onToggle: () => void;
}) {
	const glow = () => 0.25 + (props.brightness / 100) * 0.55;

	return (
		<button
			type="button"
			aria-label={props.on ? "Turn light off" : "Turn light on"}
			aria-pressed={props.on ? "true" : "false"}
			onClick={props.onToggle}
			class={[
				"group relative grid aspect-square w-[min(42vh,20vw)] shrink-0 place-items-center rounded-full border transition-all duration-500 outline-none focus-visible:ring-4 focus-visible:ring-blue-400/60 active:scale-95",
				props.on ? "border-blue-300/30 bg-surface-2" : "border-blue-400/10 bg-surface",
			]}
			style={{
				"box-shadow": props.on
					? `0 0 0 10px rgb(59 130 246 / 0.06), 0 0 80px 0 color-mix(in srgb, ${props.color} ${Math.round(glow() * 100)}%, transparent), inset 0 0 50px color-mix(in srgb, ${props.color} 18%, transparent)`
					: "0 0 0 10px rgb(59 130 246 / 0.03), inset 0 2px 20px rgb(0 0 0 / 0.5)",
			}}
		>
			<svg
				viewBox="0 0 24 24"
				fill="none"
				stroke-width="1.5"
				stroke-linecap="round"
				stroke-linejoin="round"
				class="size-2/5 transition-all duration-500"
				style={{
					stroke: props.on ? props.color : "#475569",
					filter: props.on ? `drop-shadow(0 0 14px ${props.color})` : "none",
				}}
			>
				<path
					d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"
					style={{
						fill: props.on ? props.color : "transparent",
						"fill-opacity": props.on ? glow() * 0.5 : 0,
					}}
				/>
				<path d="M9 18h6" />
				<path d="M10 22h4" />
			</svg>
			<span
				class={[
					"absolute bottom-[14%] text-sm font-semibold tracking-[0.3em] uppercase transition-colors",
					props.on ? "text-blue-100/80" : "text-slate-600",
				]}
			>
				{props.on ? "On" : "Off"}
			</span>
		</button>
	);
}
