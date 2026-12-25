export function record(value: unknown): Record<string, unknown> {
	if (!value || typeof value !== "object" || Array.isArray(value))
		throw new Error("Missing memory effect record.");
	return value as Record<string, unknown>;
}
export function rows(value: unknown) {
	if (!Array.isArray(value) || value.length > 256)
		throw new Error("Invalid memory layer list.");
	return value.map(record);
}
export function numberValue(value: unknown) {
	if (typeof value !== "number" || !Number.isFinite(value))
		throw new Error("Invalid memory animation value.");
	return value;
}
function vector(value: unknown) {
	return (Array.isArray(value) ? value : [value]).map(numberValue);
}
function curve({ t, a, b }: { t: number; a: number; b: number }) {
	return t * (3 * a + t * (3 * b - 6 * a + t * (1 + 3 * a - 3 * b)));
}
function ease({
	x,
	a,
	b,
	c,
	d,
}: {
	x: number;
	a: number;
	b: number;
	c: number;
	d: number;
}) {
	if (a === b && c === d) return x;
	let lo = 0,
		hi = 1;
	for (let j = 0; j < 23; j++) {
		const t = (lo + hi) / 2;
		if (curve({ t, a, b: c }) < x) lo = t;
		else hi = t;
	}
	return curve({ t: (lo + hi) / 2, a: b, b: d });
}
// These templates interpolate eased endpoints, even when the exported path carries tangents.
export function memoryTrack({
	property,
	angle = false,
}: {
	property: unknown;
	angle?: boolean;
}) {
	const k = record(property).k;
	if (!Array.isArray(k) || typeof k[0] === "number") {
		const value = vector(k);
		return (_t: number) => value;
	}
	const keys = rows(k).map((item) => {
		const incoming = item.i && record(item.i),
			outgoing = item.o && record(item.o);
		const point = (v: unknown) =>
			angle ? ((numberValue(v) + 540) % 360) - 180 : numberValue(v);
		return {
			t: numberValue(item.t),
			v: vector(item.s).map(point),
			a: outgoing ? vector(record(outgoing).x)[0] : 0,
			b: outgoing ? vector(record(outgoing).y)[0] : 0,
			c: incoming ? vector(record(incoming).x)[0] : 1,
			d: incoming ? vector(record(incoming).y)[0] : 1,
		};
	});
	if (
		!keys.length ||
		keys.some(
			(key, i) =>
				key.v.length !== keys[0].v.length || (i > 0 && key.t <= keys[i - 1].t)
		)
	)
		throw new Error("Invalid memory timeline.");
	return (t: number) => {
		if (t <= keys[0].t) return keys[0].v;
		for (let i = 0; i + 1 < keys.length; i++) {
			const start = keys[i],
				end = keys[i + 1];
			if (t >= end.t) continue;
			const u = ease({ ...start, x: (t - start.t) / (end.t - start.t) });
			return start.v.map((p, j) => p + (end.v[j] - p) * u);
		}
		return keys[keys.length - 1].v;
	};
}
export function effectValue({
	layer,
	name,
	index = 0,
}: {
	layer: unknown;
	name: string;
	index?: number;
}) {
	const effects = rows(record(layer).ef),
		values = rows(effects[index]?.ef);
	return memoryTrack({ property: values.find((item) => item.nm === name)?.v });
}
export interface MemorySettings {
	data: unknown;
	width: number;
	height: number;
	speed: number;
	effectId: string;
	textures: readonly { width: number; height: number }[];
}
export function aeTick({
	seconds,
	speed,
	period,
}: {
	seconds: number;
	speed: number;
	period: number;
}) {
	// Rounding before the remainder determines which side of the loop seam is sampled.
	const tick = Math.fround(((Math.round(seconds * 1e6) * speed) / 1e6) * 30);
	return period ? tick % period : tick;
}
