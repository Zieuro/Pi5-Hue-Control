import type { JSX } from "@solidjs/web";

/** A titled card that fills the space its parent gives it. */
export function Panel(props: {
	title: string;
	aside?: JSX.Element;
	class?: string;
	children: JSX.Element;
}) {
	return (
		<section
			class={`flex min-h-0 flex-col rounded-3xl border border-blue-400/10 bg-surface/80 p-[clamp(0.625rem,1.5vh,1rem)] shadow-xl shadow-black/30 ${props.class ?? ""}`}
		>
			<header class="mb-[clamp(0.375rem,1.1vh,0.75rem)] flex items-center justify-between px-1">
				<h2 class="text-xs font-semibold tracking-[0.2em] text-blue-200/60 uppercase">
					{props.title}
				</h2>
				<div class="text-xs text-slate-500">{props.aside}</div>
			</header>
			<div class="min-h-0 flex-1">{props.children}</div>
		</section>
	);
}
