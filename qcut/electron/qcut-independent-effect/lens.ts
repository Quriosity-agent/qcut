export type LensKind = "hex-lens" | "bubble-lens";
interface Settings {
	kind: LensKind;
	width: number;
	height: number;
	values?: readonly (number | undefined)[];
}
interface Plane {
	input: Uint8Array;
	width: number;
	height: number;
}
function envelope({ progress, speed }: { progress: number; speed: number }) {
	if (speed <= 0.01) return 1;
	const span =
		speed < 1 / 3
			? 2 - (speed - 0.01) / (1 / 3 - 0.01)
			: 1 - 0.75 * (speed - 1 / 3);
	return Math.max(0, Math.min(1, 1 - progress / span));
}
const curve = [20, 19, 17, 15, 13, 11, 8, 5, 2];
function blurWeights({ step }: { step: number }) {
	const radius = Math.ceil(step * 8);
	const weights = new Float64Array(radius + 1);
	for (let i = 0; i < curve.length; i++) {
		const distance = Math.round(i * step * 256) / 256;
		const start = Math.floor(distance),
			q = distance - start;
		weights[start] += curve[i] * (1 - q);
		if (q > 0) weights[start + 1] += curve[i] * q;
	}
	const sum = curve.reduce((a, b) => a + b) * 2 - curve[0];
	weights[0] = 2 * weights[0] - curve[0];
	return { weights, sum };
}
function prefilter({
	input,
	width,
	height,
	weights,
	sum,
}: { weights: Float64Array; sum: number } & Plane) {
	let layer = input;
	for (const horizontal of [true, false]) {
		const dest = new Uint8ClampedArray(input);
		const stride = horizontal ? 4 : 4 * width;
		const size = horizontal ? width : height;
		const radius = weights.length - 1;
		const center = weights[0];
		for (let p = 0; p < input.length; p += 4) {
			const t = horizontal ? (p / 4) % width : Math.floor(p / (width * 4));
			for (let c = 0; c < 3; c++) {
				let value = layer[p + c] * center;
				for (let k = 1; k <= radius; k++) {
					const a = p + c - Math.min(k, t) * stride;
					const b = p + c + Math.min(k, size - 1 - t) * stride;
					value += weights[k] * (layer[a] + layer[b]);
				}
				dest[p + c] = value / sum;
			}
		}
		layer = new Uint8Array(dest.buffer);
	}
	return layer;
}
interface Offset {
	x: number;
	y: number;
	weight: number;
}
function quantize({ offsets }: { offsets: Offset[] }) {
	return offsets.map(({ x, y, weight }) => {
		const h = Math.round(x * 256) / 256,
			v = Math.round(y * 256) / 256;
		const left = Math.floor(h),
			top = Math.floor(v);
		return { left: left * 4, top, fx: h - left, fy: v - top, weight };
	});
}
function samplePass({
	input,
	width,
	height,
	taps,
	intensity = 0,
}: Plane & { taps: ReturnType<typeof quantize>; intensity?: number }) {
	const dest = new Uint8ClampedArray(input);
	// All pixels share the same fractional texel offsets. Accumulate one row at a time.
	const pitch = width * 4;
	const primary = new Float32Array(pitch),
		secondary = new Float32Array(pitch);
	for (let row = 0; row < height; row++) {
		primary.fill(0);
		secondary.fill(0);
		for (const { left, top, fx, fy, weight } of taps) {
			const near = Math.min(height - 1, Math.max(0, row + top)) * pitch;
			const far = Math.min(height - 1, Math.max(0, row + top + 1)) * pitch;
			const last = pitch - 4;
			for (let i = 0; i < pitch; i += 4) {
				const a = Math.max(0, Math.min(last, i + left)),
					b = Math.max(0, Math.min(last, i + left + 4));
				for (let c = 0; c < 3; c++) {
					const t =
						input[near + a + c] +
						(input[near + b + c] - input[near + a + c]) * fx;
					const d =
						input[far + a + c] + (input[far + b + c] - input[far + a + c]) * fx;
					const value = t + (d - t) * fy;
					if (intensity > 0) {
						primary[i + c] += value;
						secondary[i + c] = Math.max(secondary[i + c], value);
					} else {
						const scale = weight * brightness[Math.round(value * 128)];
						primary[i + c] += scale * value;
						secondary[i + c] += scale;
					}
				}
			}
		}
		for (let i = 0; i < pitch; i++) {
			if (i % 4 === 3) continue;
			const mean = primary[i] / taps.length;
			dest[row * pitch + i] =
				intensity > 0
					? mean + (secondary[i] - mean) * Math.min(1, (mean * intensity) / 255)
					: primary[i] / secondary[i];
		}
	}
	return new Uint8Array(dest.buffer);
}
function hex({ step }: { step: number }) {
	return [0, Math.PI / 3, -Math.PI / 3].map((angle) => {
		const dx = step * Math.cos(angle),
			dy = -step * Math.sin(angle);
		const offsets = Array.from({ length: 33 }, (_, k) => ({
			x: (k - 16) * dx,
			y: (k - 16) * dy,
			weight: 1,
		}));
		return quantize({ offsets });
	});
}
function smooth({ v }: { v: number }) {
	const t = Math.max(0, Math.min(v, 1));
	return t * t * (3 - 2 * t);
}
function ring({ power }: { power: number }) {
	const count = power > 0.5 ? Math.floor(120 * power + 1) + 1 : 61;
	let x = 0,
		y = Math.min(0.5, power) * 0.35 * 2.5 * 2;
	const radii = [1];
	for (let k = 0; k < count; k++) radii.push(radii[k] + 1 / radii[k]);
	return radii.slice(0, Math.min(count, 120)).flatMap((r) => {
		const d = r / radii[count];
		const weight = smooth({ v: 10 * (1 - d) }) * smooth({ v: 10 * (d - 0.8) });
		const factor = (r - 1) * (1.5 - 0.5 * d);
		const ox = x;
		x = -0.73735 * x - 0.67539 * y;
		y = 0.67539 * ox - 0.73735 * y;
		return weight > 0 ? [{ x: x * factor, y: -y * factor, weight }] : [];
	});
}
export const brightness = Float32Array.from(
	{ length: 255 * 128 + 1 },
	(_, j) => 0.4 + 539.35 * (j / (128 * 255)) ** 9
);
export function lensPlan({ kind, width, height, values = [] }: Settings) {
	if (
		!Number.isInteger(width) ||
		!Number.isInteger(height) ||
		width < 1 ||
		height < 1
	)
		throw new RangeError("Invalid lens effect dimensions.");
	const hexagonal = kind === "hex-lens";
	const power = values[1] ?? 0.8;
	const size = values[0];
	const reverse = hexagonal && (values[3] ?? 0) > 0.5;
	const speed = (hexagonal ? values[2] : size) ?? 0.5;
	const pattern = ring({ power });
	const mainSize = Math.max(width, height) / 720;
	return ({
		seconds,
		duration = 3,
	}: {
		seconds: number;
		duration?: number;
	}) => {
		if (
			!Number.isFinite(seconds) ||
			seconds < 0 ||
			!Number.isFinite(duration) ||
			duration <= 0
		)
			throw new RangeError("Invalid lens effect frame.");
		// Native scripts use a three-second clock even on shorter effect spans.
		const phase = Math.round(seconds * 1e6) / 1e6 / Math.max(3, duration);
		const scale = envelope({ progress: reverse ? 1 - phase : phase, speed });
		if (scale === 0 || (hexagonal && size === 0)) return null;
		const step = hexagonal
			? scale * mainSize * (size === undefined ? 0.4 : 0.4 * size)
			: (0.6 * scale * Math.min(width, height)) / 720;

		const blur = blurWeights({ step });
		if (hexagonal)
			return {
				blur,
				passes: hex({
					step: scale * mainSize * (size === undefined ? 3 : 1.2 * size),
				}),
				intensity: values[1] === undefined ? 1 : 1 + 4 * power,
			};
		const offsets = pattern.map(({ x, y, weight }) => ({
			x: x * mainSize * scale,
			y: y * mainSize * scale,
			weight,
		}));
		return { blur, passes: [quantize({ offsets })], intensity: 0 };
	};
}

export function createLens(settings: Settings) {
	const { width, height } = settings;
	const prepare = lensPlan(settings);
	return ({
		input,
		seconds,
		duration = 3,
	}: {
		input: Uint8Array;
		seconds: number;
		duration?: number;
	}) => {
		if (input.length !== width * height * 4)
			throw new RangeError("Invalid lens effect frame.");
		const plan = prepare({ seconds, duration });
		if (!plan) return new Uint8Array(input);
		const { blur, passes, intensity } = plan;
		let layer = intensity
			? input
			: prefilter({ width, height, input, ...blur });
		for (const taps of passes)
			layer = samplePass({ width, height, input: layer, taps, intensity });
		return intensity
			? prefilter({ width, height, input: layer, ...blur })
			: layer;
	};
}
