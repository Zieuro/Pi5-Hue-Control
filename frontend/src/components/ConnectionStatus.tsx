/**
 * A small pill shown while the bulb isn't connected. Hidden when all is well.
 * `problem` is the server's reason, shown in full as a tooltip.
 */
export function ConnectionStatus(props: { connected: boolean; problem: string | null }) {
	// "Connecting…" is normal while starting up; anything else is a real problem.
	const connecting = () => !props.problem || props.problem.startsWith("Connecting");

	return (
		<>
			{!props.connected && (
				<div
					role="status"
					title={props.problem ?? undefined}
					class="absolute top-4 left-4 flex items-center gap-2 rounded-full border border-blue-400/15 bg-surface/90 px-3 py-1.5 text-xs text-blue-100/70"
				>
					<span
						class={[
							"size-2 rounded-full",
							connecting() ? "animate-pulse bg-blue-400" : "bg-amber-400",
						]}
					/>
					{connecting() ? "Connecting…" : "Bulb unreachable"}
				</div>
			)}
		</>
	);
}
