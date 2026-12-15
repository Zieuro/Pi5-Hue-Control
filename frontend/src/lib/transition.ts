import { flush } from "solid-js";

/**
 * Runs `update` (some signal writes that change what's on screen) as an
 * animated transition, using the browser's View Transitions API: the browser
 * takes a picture of the screen, applies the update, then animates from the
 * old picture to the new screen. The animations themselves are in index.css.
 *
 * Without the API, or if the system asks for reduced motion, the update just
 * happens instantly.
 */
export function withTransition(update: () => void) {
	const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
	if (!document.startViewTransition || reduceMotion) {
		update();
		return;
	}
	document.startViewTransition(() => {
		update();
		// Solid batches signal writes and applies them a moment later; flush()
		// applies them now, so the browser sees the new screen straight away.
		flush();
	});
}
