import { createTurbulentFlash } from "./turbulent-flash.js";
import { createGaussian } from "./gaussian.js";
import { interpolatedAxis } from "./raster.js";
export type ChannelKind =
	| "turbulent-flash"
	| "scan-glitch"
	| "soft-blur"
	| "rgb-jolt"
	| "screen-wave"
	| "grain"
	| "radial-fringe";
interface Settings {
	kind: ChannelKind;
	width: number;
	height: number;
	values?: readonly (number | undefined)[];
	frameRate?: number;
}
interface Frame {
	input: Uint8Array;
	seconds: number;
}
const f = Math.fround;

function sampler({
	width,
	height,
	input,
}: {
	width: number;
	height: number;
	input: Uint8Array;
}) {
	return ({ x, y, channel }: { x: number; y: number; channel: number }) => {
		const px = Math.max(0, Math.min(width - 1, Math.round(x * 256) / 256));
		const py = Math.max(0, Math.min(height - 1, Math.round(y * 256) / 256));
		const x0 = Math.floor(px),
			y0 = Math.floor(py);
		const a = (y0 * width + x0) * 4 + channel;
		const b = a + (x0 + 1 < width ? 4 : 0),
			dy = y0 + 1 < height ? width * 4 : 0;
		const top = input[a] + (input[b] - input[a]) * (px - x0);
		const bottom = input[a + dy] + (input[b + dy] - input[a + dy]) * (px - x0);
		return top + (bottom - top) * (py - y0);
	};
}
const zoomKeys = [1, 1.07, 1.1, 1.13, 1.17, 1.2, 1.2];

function jolt({ width, height, values = [] }: Settings) {
	const [speed = 0.33, horizontal = 0.75, vertical = 0.75] = values;
	const clock = 30 * (0.5 + 1.5 * speed);
	return ({ input, seconds }: Frame) => {
		const tick = Math.floor((Math.round(seconds * 1e6) / 1e6) * clock) % 15;
		const scale = f(zoomKeys[tick] ?? 1);
		if (scale === 1) return new Uint8Array(input);
		const delta = scale - 1;
		const result = new Uint8ClampedArray(input.length);
		const sample = sampler({ width, height, input });
		for (let channel = 0; channel < 4; channel++) {
			const offset = channel === 0 ? 0.4 : channel === 2 ? 0.2 : 0;
			const ox = delta * (0.5 - offset * (horizontal - 0.5));
			const oy = delta * (0.5 - offset * (vertical - 0.5));
			for (let y = 0; y < height; y++) {
				const row = height * (1 - oy) - (height - y - 0.5) / scale - 0.5;
				for (let x = 0; x < width; x++) {
					const col = width * ox + (x + 0.5) / scale - 0.5;
					result[(y * width + x) * 4 + channel] = sample({
						x: col,
						y: row,
						channel,
					});
				}
			}
		}
		return new Uint8Array(result.buffer);
	};
}

function screenWave({ width, height, values = [], frameRate = 24 }: Settings) {
	const [speed, intensity, size] = values;
	const rate = f(size === undefined ? 2 : 0.7 + 1.8 * size);
	const span = f(intensity === undefined ? 0.04 : 0.015 + 0.075 * intensity);
	const frequency = f(speed === undefined ? 10 : 5 + 13 * speed);
	// The source shader rounds π to five decimal places before sampling.
	const halfTurn = Math.round(Math.PI * 1e5) / 1e5;
	const rows = Float32Array.from(
		{ length: height },
		(_, y) =>
			Math.sin((((1 - (y + 0.5) / height) * rate * 2) % 2) * halfTurn) * span
	);
	return ({ input, seconds }: Frame) => {
		// Each rendered frame advances the wave by 20 ms regardless of the source rate.
		const tick = Math.round(seconds * frameRate) + 1;
		const phase = f(Math.sin(f((tick * 0.02 - 1) * frequency + 1)));
		const result = new Uint8ClampedArray(input.length);
		for (let y = 0; y < height; y++) {
			const shift = rows[y] * phase * width;
			const row = y * width;
			for (let x = 0; x < width; x++) {
				const u = x + 0.5 + shift;
				const mirrored = Math.min(Math.abs(u), 2 * width - u) - 0.5;
				const col = Math.min(
					width - 1,
					Math.max(0, Math.round(mirrored * 256) / 256)
				);
				const left = Math.floor(col);
				const a = (row + left) * 4,
					b = a + (left + 1 < width ? 4 : 0);
				for (let c = 0; c < 4; c++) {
					result[(row + x) * 4 + c] =
						input[a + c] + (input[b + c] - input[a + c]) * (col - left);
				}
			}
		}
		return new Uint8Array(result.buffer);
	};
}

function grain({ width, height, values = [] }: Settings) {
	const x = interpolatedAxis({ length: width, other: height }).map(
		(u) => u + 4
	);
	const y = interpolatedAxis({ length: height, other: width })
		.reverse()
		.map((v) => v + 224);
	const strength = f((values[0] ?? 0.5) * 80);
	const period = f(0.01);
	return ({ input, seconds }: Frame) => {
		const t = f(3 + (f(Math.round(seconds * 1e6) / 1e6) % 10));
		const result = new Uint8ClampedArray(input);
		let p = 0;
		for (let j = 0; j < height; j++) {
			for (let i = 0; i < width; i++) {
				const seed = f(f(x[i] * y[j]) * t);
				const next = f(seed + 1);
				const hash = f(
					(next - Math.floor(f(seed * f(1 / 13))) * 13) *
						(next - Math.floor(f(seed * f(1 / 123))) * 123)
				);
				// Quantize the division before truncation, then preserve the fused remainder.
				const level = f(hash - Math.floor(f(hash * 100)) * period);
				const offset = f(f(level - period * 0.5) * strength) * 255;
				result[p] += offset;
				result[p + 1] += offset;
				result[p + 2] += offset;
				p += 4;
			}
		}
		return new Uint8Array(result.buffer);
	};
}

export function createChannel(settings: Settings) {
	const { width, height, frameRate = 24 } = settings;
	if (
		!Number.isInteger(width) ||
		!Number.isInteger(height) ||
		width < 1 ||
		height < 1 ||
		!Number.isFinite(frameRate) ||
		frameRate <= 0
	)
		throw new RangeError("Invalid channel effect dimensions or frame rate.");
	const draw = {
		"turbulent-flash": createTurbulentFlash,
		"scan-glitch": scan,
		"soft-blur": createGaussian,
		"rgb-jolt": jolt,
		"screen-wave": screenWave,
		grain,
		"radial-fringe": radial,
	}[settings.kind](settings);
	return ({ input, seconds }: Frame) => {
		if (!Number.isFinite(seconds) || seconds < 0)
			throw new RangeError("Invalid channel effect time.");
		if (input.length !== settings.width * settings.height * 4)
			throw new RangeError("Expected an RGBA frame.");
		return draw({ input, seconds });
	};
}

function radial({ width, height, values = [] }: Settings) {
	const [blur = 0.25, fringe = 0.55] = values;
	const size = blur / 36;
	const shift = 0.32 * fringe - 0.16;
	const radii = new Float32Array(width * height);
	const cx = (width - 1) * 0.5,
		cy = (height - 1) * 0.5;
	for (let j = 0; j < height; j++)
		for (let i = 0; i < width; i++) {
			const u = (i - cx) / width,
				v = (j - cy) / height;
			radii[j * width + i] = Math.sqrt(u * u + v * v);
		}
	return ({ input }: Frame) => {
		const layer = new Uint8ClampedArray(input);
		for (let j = 0; j < height; j++)
			for (let i = 0; i < width; i++) {
				const p = j * width + i;
				const factor = radii[p] * size;
				const dx = (i - cx) * factor,
					dy = (j - cy) * factor;
				let red = 0,
					green = 0,
					blue = 0;
				// Accumulate all three channels at a common tap before advancing along the ray.
				for (let k = -10; k <= 10; k++) {
					const col = Math.min(
						width - 1,
						Math.max(0, Math.round((i + k * dx) * 256) / 256)
					);
					const row = Math.min(
						height - 1,
						Math.max(0, Math.round((j + k * dy) * 256) / 256)
					);
					const l = Math.floor(col),
						t = Math.floor(row);
					const a = (t * width + l) * 4,
						b = a + (l + 1 < width ? 4 : 0),
						stride = t + 1 < height ? width * 4 : 0;
					const u = col - l,
						v = row - t;
					const tl = (1 - u) * (1 - v),
						tr = u * (1 - v),
						bl = (1 - u) * v,
						br = u * v;
					red +=
						tl * input[a] +
						tr * input[b] +
						bl * input[a + stride] +
						br * input[b + stride];
					green +=
						tl * input[a + 1] +
						tr * input[b + 1] +
						bl * input[a + stride + 1] +
						br * input[b + stride + 1];
					blue +=
						tl * input[a + 2] +
						tr * input[b + 2] +
						bl * input[a + stride + 2] +
						br * input[b + stride + 2];
				}
				layer[p * 4] = red / 21;
				layer[p * 4 + 1] = green / 21;
				layer[p * 4 + 2] = blue / 21;
			}
		const tex = sampler({ input: new Uint8Array(layer.buffer), width, height });
		const result = layer.slice();
		for (let j = 0; j < height; j++)
			for (let i = 0; i < width; i++) {
				const p = j * width + i;
				const d = shift * radii[p];
				result[p * 4] = tex({
					x: i + d * width,
					y: j - d * height,
					channel: 0,
				});
				result[p * 4 + 2] = tex({
					x: i - d * width,
					y: j + d * height,
					channel: 2,
				});
			}
		return new Uint8Array(result.buffer);
	};
}

// Match noise-sine.hpp's 24-bit phase grid. Tiny sine errors can select
// a different scanline when the texture hash wraps.
function noiseSine({ x }: { x: number }) {
	const phase0 = x / (2 * Math.PI);
	const rem = (phase0 - Math.round(phase0)) * 2;
	const phase = f(Math.abs(rem - Math.round(rem)) * (rem >= 0 ? 1 : -1));
	const cell = Math.floor(Math.abs(phase) * 16777216) / 16777216;
	const gain = f(
		(cell === 0 ? Math.PI : Math.sin(Math.PI * cell) / cell) - 35e-9
	);
	return f(phase * gain);
}

// Each twelve-tick burst has eight active keys followed by four idle ticks.
// Entries hold jitter amplitude, cutoff, horizontal drift and vertical phase.
const scanKeys = [
	[0.03, 0.9, 0.025, 0.05],
	[0.01, 0.77, 0.035, 0.04],
	[0.02, 0.8, 0.05, 0.03],
	[0.06, 0.65, 0.025, 0.08],
	[0.065, 0.45, 0.04, 0.07],
	[0.05, 0.7, 0.035, 0.06],
	[0.03, 0.35, 0.03, 0.05],
	[0.04, 0.65, 0.02, 0.02],
	[0.04, 0.9, 0.035, 0.04],
	[0.07, 0.68, 0.055, 0.06],
	[0.06, 0.7, 0.04, 0.15],
	[0.075, 0.85, 0.02, 0.1],
	[0.03, 0.44, 0.025, 0.2],
	[0.035, 0.56, 0.07, 0.1],
	[0.05, 0.78, 0.006, 0.04],
	[0.065, 0.89, 0.04, 0.03],
	[0.073, 0.94, 0.025, 0.08],
	[0.05, 0.88, 0.025, 0.05],
	[0.08, 0.65, 0.015, 0.07],
	[0.05, 0.32, 0.025, 0.03],
	[0.07, 0.63, 0.0075, 0.09],
	[0.035, 0.85, 0.075, 0.07],
	[0.017, 0.92, 0.0175, 0.06],
	[0.04, 0.95, 0.015, 0.15],
	[0.038, 0.82, 0.04, 0.03],
	[0.02, 0.95, 0.035, 0.07],
	[0.025, 0.82, 0.025, 0.09],
	[0.08, 0.72, 0.035, 0.08],
	[0.055, 0.35, 0.02, 0.05],
	[0.025, 0.25, 0.045, 0.02],
	[0.06, 0.4, 0.03, 0.01],
	[0.02, 0.74, 0.025, 0.04],
	[0.022, 0.87, 0.015, 0.05],
	[0.04, 0.6, 0.02, 0.02],
	[0.03, 0.39, 0.035, 0.04],
	[0.016, 0.24, 0.0275, 0.06],
	[0.028, 0.49, 0.02, 0.08],
	[0.02, 0.6, 0.015, 0.05],
	[0.045, 0.88, 0.01, 0.02],
	[0.03, 0.85, 0.008, 0.01],
	[0.014, 0.95, 0.02, 0.04],
	[0.03, 0.88, 0.026, 0.06],
	[0.022, 0.64, 0.046, 0.09],
	[0.034, 0.28, 0.032, 0.08],
	[0.075, 0.37, 0.016, 0.06],
	[0.056, 0.54, 0.015, 0.02],
	[0.012, 0.66, 0.04, 0.01],
	[0.034, 0.82, 0.02, 0.03],
];
function scan({ width, height, values = [] }: Settings) {
	const [speed = 0.33, intensity = 1, h = 0.75, v = 0.5] = values;
	const positions = interpolatedAxis({ length: width, other: height });
	const horizontal = (h - 0.5) * 4;
	const vertical = ((v - 0.5) * 4 * width) / height;
	const rows = interpolatedAxis({ length: height, other: width, invert: true });
	const seeds = rows.map((y) => {
		const seed = f(noiseSine({ x: f(y * f(12.9898)) }) * f(43758.5453));
		return (seed - Math.floor(seed)) * 2 - 1;
	});
	return ({ input, seconds }: Frame) => {
		const time = Math.round(seconds * 1e6) / 1e6;
		const frame = Math.floor(time * (0.5 + 1.5 * speed) * 30) % 72;
		if (frame % 12 >= 8) return new Uint8Array(input);
		const [range, threshold, drift, phase] =
			scanKeys[(frame % 12) + 8 * Math.floor(frame / 12)];
		const result = new Uint8ClampedArray(input);
		const sample = sampler({ width, height, input });
		for (let j = 0; j < height; j++) {
			const y = rows[j];
			const random = seeds[j];
			const jitter =
				Math.abs(random) >= f(threshold)
					? random * f(f(range) * f(intensity))
					: 0;
			const shift =
				f(noiseSine({ x: f(y + f(phase)) }) * f(drift)) * f(horizontal);
			const ty = f(y + f(phase) * f(vertical));
			const row = (1 - (ty - Math.floor(ty))) * height - 0.5;
			for (let i = 0; i < width; i++) {
				const p = (j * width + i) * 4;
				const uv = f(positions[i] + jitter);
				const col = (uv - Math.floor(uv)) * width - 0.5;
				const green = f(uv + shift);
				result[p] = sample({ x: col, y: j, channel: 0 });
				result[p + 1] = sample({
					x: (green - Math.floor(green)) * width - 0.5,
					y: row,
					channel: 1,
				});
				result[p + 2] = sample({ x: col, y: j, channel: 2 });
			}
		}
		return new Uint8Array(result.buffer);
	};
}
