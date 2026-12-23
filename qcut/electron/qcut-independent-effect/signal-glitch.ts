import { sampler, noiseSine } from "./channel-texture.js";
import {
	halfBlur,
	resizePass,
	halfSize,
	type SignalOptions,
} from "./signal-pass.js";
const f = Math.fround;
function random({
	x,
	y,
	frequency = 4.1414,
}: {
	x: number;
	y: number;
	frequency?: number;
}) {
	const seed = f(f(x * f(12.9898)) + y * f(frequency));
	const hash = f(noiseSine({ x: seed }) * f(43758.5453));
	return hash - Math.floor(hash);
}
export function createNeon({ width, height, values = [] }: SignalOptions) {
	const [speed = 0.33] = values;
	return ({ input, seconds }: { input: Uint8Array; seconds: number }) => {
		const t = f((Math.round(seconds * 1e6) / 1e6) * (0.5 + 1.5 * speed));
		const tick = f(Math.floor(f(t * 30)) * f(1 / 30));
		const a = random({ x: tick, y: tick, frequency: 78.233 });
		const b = random({ x: a, y: a, frequency: 78.233 });
		// In the model-free route no foreground mask is provided. The two
		// scanlines affect the image before the half-size pass is resolved.
		const offset = (row: number) =>
			row > b && row < b + 0.01
				? -b * 0.325
				: row > a && row < a + 0.01
					? -a * 0.2
					: 0;
		const layer = resizePass({
			source: { width, height, input },
			...halfSize({ width, height }),
			offset: t % 1 < 0.15 ? offset : undefined,
		});
		const result = resizePass({ source: layer, width, height }).input;
		for (let i = 3; i < result.length; i += 4) result[i] = input[i];
		return result;
	};
}
const taps = Array.from({ length: 9 }, (_, j) => Math.exp(-j / 224));
const sum = 2 * taps.reduce((a, b) => a + b) - taps[0];
const weights = taps.map((x) => x / sum);
const steps = taps.map((_, j) => j * 2);
export function createEdgeGlitch({
	width,
	height,
	values = [],
}: SignalOptions) {
	const [speed = 0.33, h = 0.75, v = 0.5] = values;
	return ({ input, seconds }: { input: Uint8Array; seconds: number }) => {
		const t = f(Math.round(seconds * 1e6) / 1e6);
		const phase = f(t * 0.5 * f(0.5 + 1.5 * f(speed))) % 1;
		const amount = f(phase * f(0.8));
		const time = Math.floor(f(phase * phase * 28.8));
		const seed = f(time + amount);
		const slices = Array.from(
			{ length: Math.floor(10 * amount) + 1 },
			(_, j) => {
				const start = random({ x: seed, y: 2345 + j });
				const extent = random({ x: seed, y: 9035 + j }) * 0.25;
				const shift = (random({ x: seed, y: 9625 + j }) - 0.5) * amount * 0.4;
				return {
					start,
					end: (start + extent) % 1,
					dx: shift * (h - 0.5),
					dy: (shift * (v - 0.5) * width) / height,
				};
			}
		);
		slices.reverse();
		const dx = ((random({ x: seed, y: 3545 }) - 0.5) * amount * width) / 30;
		const dy = ((random({ x: time, y: 7205 }) - 0.5) * amount * height) / 30;
		const ch = random({ x: seed, y: 9545 });
		const swap = ch < 0.33 ? 0 : ch < 0.66 ? 1 : 2;
		const blur = halfBlur({ source: { width, height, input }, steps, weights });
		const blurred = sampler(blur);
		const read = sampler({ width, height, input });
		const out = new Uint8ClampedArray(input);
		for (let j = 0; j < height; j++) {
			const row = 1 - (j + 0.5) / height;
			const slice = slices.find(({ start, end }) => row >= start && row <= end);
			const ty = row + (slice?.dy ?? 0);
			const by = (1 - row) * blur.height - 0.5;
			const y = (1 - (ty - Math.floor(ty))) * height - 0.5;
			for (let i = 0; i < width; i++) {
				const p = (j * width + i) * 4;
				const bx = ((i + 0.5) * blur.width) / width - 0.5;
				const delta =
					0.299 * (input[p] - blurred({ x: bx, y: by, channel: 0 })) +
					0.587 * (input[p + 1] - blurred({ x: bx, y: by, channel: 1 })) +
					0.114 * (input[p + 2] - blurred({ x: bx, y: by, channel: 2 }));
				if (delta <= 0) continue;
				const mask = Math.min(255, Math.round(7.6 * delta)) / 255;
				const tx = (i + 0.5) / width + (slice?.dx ?? 0);
				const x = (tx - Math.floor(tx)) * width - 0.5;
				for (let c = 0; c < 3; c++) {
					if (c !== swap && !slice) continue;
					const value = read({
						x: c === swap ? i + dx : x,
						y: c === swap ? j - dy : y,
						channel: c,
					});
					out[p + c] += (value - out[p + c]) * mask;
				}
			}
		}
		return new Uint8Array(out.buffer);
	};
}
