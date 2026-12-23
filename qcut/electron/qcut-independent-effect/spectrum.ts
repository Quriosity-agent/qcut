import { sampler, noiseSine } from "./channel-texture.js";
import { interpolatedAxis } from "./raster.js";
const f = Math.fround;
function noise({ x, y }: { x: number; y: number }) {
	const value = f(
		noiseSine({ x: f(f(x * f(12.9898)) + y * f(78.233)) }) * f(43758.5453)
	);
	return value - Math.floor(value);
}
function bandMap({ time }: { time: number }) {
	const t = Math.min(1, time * 0.5);
	const tilt = Math.sin(t * Math.PI);
	const delta = t <= 0.01 ? 0 : t < 0.35 ? (t / 0.35) ** 2 : (1 - t) / 0.65;
	const sway = t < 0.35 ? (delta * t) / 0.35 : delta ** 2;
	const late = (0.4 / 0.65) ** 2;
	const exit = (0.2 / 0.65) ** 2;
	const first = 0.2 - 0.15 * sway;
	let third = 0.6 - 0.2 * sway,
		fourth = 0.65 + 0.2 * sway;
	if (t >= 0.35) {
		third = 0.4 + 0.35 * (1 - Math.max(late, sway));
		fourth = 0.85 + 0.2 * (1 - Math.max(late, sway));
		if (t > 0.6) {
			third -= 0.35 * (late - Math.max(exit, sway));
			fourth -= 0.55 * (late - Math.max(exit, sway));
			if (t > 0.8) {
				third += 0.65 * (exit - sway);
				fourth += 0.6 * (exit - sway);
			}
		}
	}
	const [a, b, c] = [0.4 + 0.15 * sway, third, fourth].sort((m, n) => m - n);
	return ({ y }: { y: number }) => {
		const center =
			y < first
				? 0.35
				: y < a
					? 1
					: y < b
						? 0.35 + 0.35 * tilt
						: y < c
							? 0.9 - 0.4 * delta
							: 0.5 + 0.3 * tilt;
		const scale = 1 - (y >= b && y < c ? 0.3 * tilt : 0.2 * delta);
		return { center, scale };
	};
}
function spectrumWeights({ samples }: { samples: number }) {
	const taps = Array.from({ length: samples }, (_, j) => {
		const w = (j * 3) / samples - 1.5;
		return [
			Math.min(1, Math.max(0, -w)),
			Math.max(0, 1 - Math.abs(w)),
			Math.max(0, Math.min(w, 1)),
		];
	});
	return [0, 1, 2].map((channel) => {
		const sum = taps.reduce((acc, v) => acc + v[channel], 0);
		return taps.flatMap((tap, j) =>
			tap[channel]
				? [{ bias: (j * (j + 1)) / (2 * samples), weight: tap[channel] / sum }]
				: []
		);
	});
}
interface Options {
	width: number;
	height: number;
	split: boolean;
	values?: readonly (number | undefined)[];
}
export function createSpectrum({ width, height, split, values = [] }: Options) {
	const [speed = 0.33, power = split ? 0.5 : 1, chroma] = values;
	const amplitude = f(power * (split ? 0.18 : 0.0599));
	const factor = split
		? chroma === undefined
			? 1
			: (chroma - 0.5) * 6
		: ((chroma ?? 0.6) - 0.5) * 10;
	const rows = interpolatedAxis({ length: height, other: width, invert: true });
	const cols = interpolatedAxis({ length: width, other: height });
	const weights = spectrumWeights({ samples: split ? 6 : 10 });
	const rate = split ? 6 : 5;
	return ({ input, seconds }: { input: Uint8Array; seconds: number }) => {
		const elapsed = (Math.round(seconds * 1e6) / 1e6) * (0.5 + 1.5 * speed);
		const time = f(split ? elapsed : Math.floor(elapsed / 0.05) / 40);
		const active = !split || time > 1;
		const map = bandMap({ time: split ? time : 2 });
		const phase = time % 32;
		const clock = f(Math.floor(f(phase * rate)) * f(1 / rate));
		const seed = noise({ x: clock, y: clock });
		const bands = f(10 * Math.min(1, f(f(1 - amplitude) * f(0.7) + seed)));
		const levels = Array.from({ length: 11 }, (_, i) => {
			const random = noise({ x: f(i * f(1 / bands)), y: phase });
			return f(
				40 * (1 - Math.min(f(0.9999999), f(0.5 - amplitude * 0.5 + random)))
			);
		});
		const lineSeeds = new Float32Array(11);
		const draw = sampler({ width, height, input });
		const dest = new Uint8ClampedArray(input.length);
		for (let j = 0; j < height; j++) {
			const y = rows[j];
			const { center, scale } = map({ y });
			const line = noise({
				x: f(Math.floor(f(y * bands)) * f(1 / bands)),
				y: phase,
			});
			const row =
				j -
				(active
					? 0.1 * (Math.max(0, 0.2 - line) - 0.1) * amplitude * height
					: 0);
			for (let k = 0; k < 11; k++) {
				const n = levels[k];
				lineSeeds[k] =
					noise({ x: f(Math.floor(f(y * n)) * f(1 / n)), y: phase }) *
					0.05 *
					amplitude *
					factor *
					(seed > 0.5 ? 1 : -1);
			}
			for (let i = 0; i < width; i++) {
				const p = (j * width + i) * 4;
				const x = f(center + (cols[i] - center) * scale);
				const u = x * width - 0.5;
				const step = active
					? width *
						lineSeeds[Math.floor(f(x * bands))] *
						(1 + 0.5 * noise({ x: f(x + phase), y: f(y + phase) }))
					: 0;
				for (let channel = 0; channel < 3; channel++) {
					let value = 0;
					if (step === 0) value = draw({ x: u, y: row, channel });
					else
						for (const { bias, weight } of weights[channel])
							value += weight * draw({ x: u + step * bias, y: row, channel });
					dest[p + channel] = value;
				}
				dest[p + 3] = input[p + 3];
			}
		}
		return new Uint8Array(dest.buffer);
	};
}
