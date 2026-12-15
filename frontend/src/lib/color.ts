/** A color picked on the wheel: hue in degrees (0–360), saturation 0–1. */
export type Hs = { h: number; s: number };

/** A white picked on the spectrum bar, as a color temperature in mireds. */
export type Ct = { ct: number };

/** Whatever the light is showing: a wheel color or a white. */
export type LightColor = Hs | Ct;

/** A saved preset: a color or white plus a brightness level (1–100). */
export type Preset = LightColor & { brightness: number };

/** Hue's white range: 153 mireds (6500K, cool) to 500 mireds (2000K, warm). */
export const CT_COOL = 153;
export const CT_WARM = 500;

export const isWhite = (c: LightColor): c is Ct => "ct" in c;

/** Strips extra fields (like a preset's brightness) down to just the color. */
export const colorOf = (c: LightColor): LightColor =>
	isWhite(c) ? { ct: c.ct } : { h: c.h, s: c.s };

/** Converts a wheel color (at full value) to a `#rrggbb` string. */
export function hsToHex({ h, s }: Hs): string {
	const f = (n: number) => {
		const k = (n + h / 60) % 6;
		const v = 1 - s * Math.max(0, Math.min(k, 4 - k, 1));
		return Math.round(v * 255)
			.toString(16)
			.padStart(2, "0");
	};
	return `#${f(5)}${f(3)}${f(1)}`;
}

/**
 * Converts `#rrggbb` to a wheel color: the reverse of hsToHex. The wheel has
 * no darkness axis (brightness is separate), so only hue and saturation are kept.
 */
export function hexToHs(hex: string): Hs {
	const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
	const max = Math.max(r, g, b);
	const range = max - Math.min(r, g, b);
	let h = 0;
	if (range > 0) {
		if (max === r) h = ((g - b) / range) % 6;
		else if (max === g) h = (b - r) / range + 2;
		else h = (r - g) / range + 4;
	}
	return { h: (h * 60 + 360) % 360, s: max === 0 ? 0 : range / max };
}

/**
 * On-screen colors for whites across the range. Exaggerated a little
 * past true blackbody color so cool and warm are easy to tell apart.
 */
const WHITE_STOPS: [mireds: number, rgb: [number, number, number]][] = [
	[153, [214, 228, 255]],
	[200, [242, 244, 255]],
	[250, [255, 241, 224]],
	[333, [255, 217, 168]],
	[400, [255, 197, 129]],
	[500, [255, 169, 77]],
];

export function ctToHex(mireds: number): string {
	const m = Math.min(Math.max(mireds, CT_COOL), CT_WARM);
	let i = 0;
	while (i < WHITE_STOPS.length - 2 && m > WHITE_STOPS[i + 1][0]) i++;
	const [m0, a] = WHITE_STOPS[i];
	const [m1, b] = WHITE_STOPS[i + 1];
	const t = (m - m0) / (m1 - m0);
	return `#${a
		.map((v, j) =>
			Math.round(v + (b[j] - v) * t)
				.toString(16)
				.padStart(2, "0"),
		)
		.join("")}`;
}

/** CSS gradient for the white spectrum, cool on the left to warm on the right. */
export const WHITE_GRADIENT = `linear-gradient(90deg, ${WHITE_STOPS.map(
	([m, rgb]) => `rgb(${rgb.join(" ")}) ${(((m - CT_COOL) / (CT_WARM - CT_COOL)) * 100).toFixed(1)}%`,
).join(", ")})`;

export const toHex = (c: LightColor) => (isWhite(c) ? ctToHex(c.ct) : hsToHex(c));

/** Short readout for headers: `#66A6FF` or `4000K`. */
export const describe = (c: LightColor) =>
	isWhite(c) ? `${Math.round(1e6 / c.ct / 50) * 50}K` : hsToHex(c).toUpperCase();
