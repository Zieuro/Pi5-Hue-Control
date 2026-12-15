/**
 * Handlers for a button that does one thing on tap and another on long-press.
 * Spread the result onto a <button>. Keyboard activation counts as a tap.
 */
export function pressable(onTap: () => void, onHold: () => void, ms = 550) {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let held = false;
	const cancel = () => {
		clearTimeout(timer);
		timer = undefined;
	};
	return {
		onPointerDown: (e: PointerEvent) => {
			if (e.button !== 0) return;
			held = false;
			cancel();
			timer = setTimeout(() => {
				held = true;
				timer = undefined;
				navigator.vibrate?.(15);
				onHold();
			}, ms);
		},
		onPointerUp: cancel,
		onPointerLeave: cancel,
		onPointerCancel: cancel,
		onContextMenu: (e: MouseEvent) => e.preventDefault(),
		onClick: () => {
			if (held) {
				held = false;
				return;
			}
			onTap();
		},
	};
}
