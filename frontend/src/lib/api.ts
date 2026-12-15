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
