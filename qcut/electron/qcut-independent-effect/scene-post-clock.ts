import { tween } from "./scene-clock.js";

export function swayClock({ ms }: { ms: number }) {
	const enter = tween({ ms, start: 50, span: 200 });
	const beat = tween({ ms, start: 250, span: 2400 });
	const exit = tween({ ms, start: 2650, span: 250 });
	const tail = exit === 1 ? 0 : 2 ** (-10 * exit);
	const seconds = 0.05 + 0.2 * enter + 2.4 * beat + 0.25 * (1 - tail);
	const phase = Math.PI * 3.2 * (seconds - 0.25);
	const amplitude =
		0.03 * enter * tail * (1 + 0.1 * Math.sin(Math.PI * 0.46 * seconds + 0.7));
	return [amplitude * Math.sin(phase), (amplitude * Math.cos(phase)) / 3];
}
export function punchClock({ ms }: { ms: number }) {
	const zoom = tween({ ms, start: 50, span: 1350 });
	const retreat = tween({ ms, start: 1460, span: 660 });
	const recover = tween({ ms, start: 2120, span: 180 }) - 1;
	const a = zoom === 0 ? 0 : 2 ** (10 * (zoom - 1));
	const b = retreat === 1 ? 1 : 1 - 2 ** (-10 * retreat);
	const c = 1 + recover ** 2 * (2.70158 * recover + 1.70158);
	return [
		1 + 0.1 * a - 0.12 * b + 0.02 * c,
		1 - 0.22 * a + 0.16 * b + 0.06 * c,
	];
}

const curves = {
	LumiContrast: { none: [0], low: [0.5, 1.2, 0.5] },
	LumiVignette: {
		none: [0],
		low: [1, 0.3, 0.2, 0.7],
		medium: [1, 0.5, 0.3, 0.5],
	},
	LumiChromaticAberration: { none: [0], low: [1, 0.3] },
	LumiExposure: { none: [0], high: [1] },
};
function readPreset({ name, key }: { name: keyof typeof curves; key: string }) {
	const table: Record<string, number[]> = curves[name];
	if (!Object.hasOwn(table, key)) throw new Error("Unknown scene preset.");
	return table[key];
}
export function presetTrack({
	text,
	name,
}: {
	text: string;
	name: keyof typeof curves;
}) {
	const blocks = text.split(
		'name:"' + name + '",presetTimeline:{defaultPreset:"none",segments:['
	);
	const body = blocks.length === 2 ? blocks[1].split("]}")[0] : "";
	if (
		!body ||
		!body.startsWith("{") ||
		!body.endsWith("}") ||
		body.length > 16384 ||
		body === blocks[1]
	)
		throw new Error("Missing scene timeline.");
	let last = 0;
	const keys = body
		.slice(1, -1)
		.split("},{")
		.map((part) => {
			const match =
				/^start:(\d+),end:(\d+),fromPreset:"(\w+)",toPreset:"(\w+)",easing:"(?:linear|step|exponentialIn|exponentialOut|backOut)"$/.exec(
					part
				);
			if (!match) throw new Error("Invalid scene segment.");
			const [, a, b, from, to] = match;
			const start = Number(a),
				end = Number(b);
			if (start < last || end <= start || end > 3000)
				throw new Error("Invalid scene interval.");
			last = end;
			return {
				start,
				end,
				from: readPreset({ name, key: from }),
				to: readPreset({ name, key: to }),
			};
		});
	// These revisions use unregistered easing aliases for post effects, so the runtime interpolates linearly.
	return ({ ms }: { ms: number }) => {
		const key = keys.find(({ end }) => end >= ms);
		if (!key) return keys[keys.length - 1].to;
		const { start, end, from, to } = key;
		if (ms <= start) return from;
		if (ms === end) return to;
		const t = (ms - start) / (end - start);
		// Sparse presets retain parameters missing from the target and start new parameters at zero.
		return Array.from({ length: Math.max(from.length, to.length) }, (_, i) => {
			const base = from[i] ?? 0;
			return base + ((to[i] ?? base) - base) * t;
		});
	};
}
export function contrastClock({
	values: [mix, amount = 1, pivot = 0.43],
}: {
	values: number[];
}) {
	const intensity = 1 + mix * (amount - 1);
	const factor = Math.exp(8.33 * intensity - 12.16) + 5.82 * intensity - 1.72;
	const center = factor * 0.25;
	function edge({ point }: { point: number }) {
		const s = 1 / (1 + Math.exp(factor * (pivot - point)));
		return [center - factor * s * (1 - s), point + 0.5 - s - pivot];
	}
	return [
		center,
		...edge({ point: 0 }),
		...edge({ point: 1 }),
		intensity,
		pivot,
		factor,
	];
}
export function vignetteClock({
	values: [mix, amount = 0, center = 0, width = 0.5],
}: {
	values: number[];
}) {
	const coefficients = [
		14.1622, -56.7089, 88.4132, -64.6869, 19.1491, -0.120212, 0.791515,
	];
	const opacity = coefficients.reduce((p, k) => (p + k) * amount, 0);
	const feather = width * (1 - 0.7 * center);
	const power = 1 / (feather >= 0.5 ? 0.4 * feather : 0.38 * feather + 0.01);
	return [
		center * (0.5 + 0.15 * center),
		power,
		0.5 - 0.17 * feather ** 2,
		opacity,
		mix,
	];
}
