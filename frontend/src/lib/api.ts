import type { LightColor, Preset } from "./color";

async function post(path: string, body?: unknown): Promise<boolean> {
	try {
		const res = await fetch(path, {
			method: "POST",
			headers: body ? { "Content-Type": "application/json" } : undefined,
			body: body ? JSON.stringify(body) : undefined,
		});
		return res.ok;
	} catch {
		return false;
	}
}

/** Runs `fn` at most once per `ms`, always delivering the latest call last. */
function throttle<A extends unknown[]>(fn: (...args: A) => unknown, ms: number) {
	let last = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let pending: A | undefined;
	return (...args: A) => {
		pending = args;
		const wait = last + ms - Date.now();
		if (wait <= 0) {
			last = Date.now();
			fn(...args);
			pending = undefined;
		} else if (!timer) {
			timer = setTimeout(() => {
				timer = undefined;
				last = Date.now();
				if (pending) fn(...pending);
				pending = undefined;
			}, wait);
		}
	};
}

export const sendPower = (on: boolean) => post(`/api/light/${on ? "on" : "off"}`);

/** Brightness level, 1–100. Throttled so dragging doesn't flood the light. */
export const sendBrightness = throttle(
	(level: number) => post("/api/light/brightness", { level }),
	120,
);

/** Color as `#rrggbb`. Throttled so dragging doesn't flood the light. */
export const sendColor = throttle((hex: string) => post("/api/light/color", { hex }), 120);

/** White temperature in mireds (153 cool – 500 warm). Throttled like color. */
export const sendTemperature = throttle(
	(mireds: number) => post("/api/light/temperature", { mireds }),
	120,
);

/** What GET /api/light returns: the bulb's state as the server last saw it. */
export type LightState = {
	connected: boolean;
	/** Why it isn't connected, e.g. "Connecting…" or "Bulb unreachable: …". */
	problem: string | null;
	on: boolean | null;
	/** 1–100 */
	brightness: number | null;
	color: { hex: string } | { mireds: number } | null;
};

/** Asks the server for the bulb's state. Returns null if the server itself can't be reached. */
export async function fetchLight(): Promise<LightState | null> {
	try {
		const res = await fetch("/api/light");
		return res.ok ? await res.json() : null;
	} catch {
		return null;
	}
}

/** Saved color slots and presets, as stored on the server (null = empty slot). */
export type SavedSlots = {
	colors: (LightColor | null)[];
	presets: (Preset | null)[];
};

/** Loads saved slots from the server. Returns null if it can't be reached. */
export async function fetchSaved(): Promise<SavedSlots | null> {
	try {
		const res = await fetch("/api/saved");
		return res.ok ? await res.json() : null;
	} catch {
		return null;
	}
}

/** Saves all slots to the server. Returns whether it worked. */
export async function putSaved(saved: SavedSlots): Promise<boolean> {
	try {
		const res = await fetch("/api/saved", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(saved),
		});
		return res.ok;
	} catch {
		return false;
	}
}
