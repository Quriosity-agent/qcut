export interface FadeOptions {
	variant: "fade-in" | "fade-out" | "white-in";
	/** Seconds since the effect began. */
	seconds: number;
	/** The clip gates the fixed three-second animation. */
	duration: number;
	/** Normalized slider, or omit for an unadjusted clock. */
	speed?: number;
	width: number;
	height: number;
	input: Uint8Array | Uint8ClampedArray;
}

const SIZE = 360;
const STEP = 1.4;
const RADIUS = 4;
const SIGMA = 2.5;
const TAPS = 2 * RADIUS + 1;
const kernel = Array.from({ length: TAPS }, (_, index) =>
	Math.exp(-0.5 * ((index - RADIUS) / SIGMA) ** 2)
);
const total = kernel.reduce((sum, weight) => sum + weight, 0);
const weights = kernel.map((weight) => weight / total);

function sampleAxis({
	length,
	count,
	step = 0,
	sourceTexture = false,
}: {
	length: number;
	count: number;
	step?: number;
	sourceTexture?: boolean;
}) {
	const taps = step ? TAPS : 1;
	const near = new Uint32Array(count * taps);
	const far = new Uint32Array(count * taps);
	const blend = new Float32Array(count * taps);
	for (let i = 0; i < count; i++) {
		const center = ((i + 0.5) * length) / count - 0.5;
		for (let k = 0; k < taps; k++) {
			const t = Math.min(length - 1, Math.max(0, center + (k - RADIUS) * step));
			const ix = i * taps + k;
			near[ix] = Math.floor(t);
			far[ix] = Math.min(near[ix] + 1, length - 1);
			const part = t - near[ix];
			blend[ix] = sourceTexture ? Math.round(part * 256) / 256 : part;
		}
	}
	return { near, far, blend };
}

// Intermediate render targets remain square even on portrait clips.
function blur({ input, width, height }: FadeOptions) {
	const xs = sampleAxis({
		sourceTexture: true,
		length: width,
		count: SIZE,
		step: (width * STEP) / SIZE,
	});
	const ys = sampleAxis({ length: height, count: SIZE, sourceTexture: true });
	const vy = sampleAxis({
		length: SIZE,
		count: SIZE,
		step: (width * STEP) / height,
	});
	const horizontal = new Uint8ClampedArray(SIZE * SIZE * 3);
	const vertical = new Uint8ClampedArray(horizontal.length);
	for (let y = 0; y < SIZE; y++) {
		const top = ys.near[y] * width * 4;
		const bottom = ys.far[y] * width * 4;
		const fy = ys.blend[y];
		for (let x = 0; x < SIZE; x++) {
			const p = (y * SIZE + x) * 3;
			for (let c = 0; c < 3; c++) {
				let sum = 0;
				for (let k = 0; k < TAPS; k++) {
					const i = x * TAPS + k;
					const a = xs.near[i] * 4 + c;
					const b = xs.far[i] * 4 + c;
					const fx = xs.blend[i];
					const left = input[top + a] * (1 - fy) + input[bottom + a] * fy;
					const right = input[top + b] * (1 - fy) + input[bottom + b] * fy;
					sum += weights[k] * (left + fx * (right - left));
				}
				horizontal[p + c] = sum;
			}
		}
	}
	for (let y = 0; y < SIZE; y++) {
		for (let x = 0; x < SIZE * 3; x++) {
			let sum = 0;
			for (let k = 0; k < TAPS; k++) {
				const i = y * TAPS + k;
				const a = horizontal[vy.near[i] * SIZE * 3 + x];
				const b = horizontal[vy.far[i] * SIZE * 3 + x];
				sum += weights[k] * (a + vy.blend[i] * (b - a));
			}
			vertical[y * SIZE * 3 + x] = sum;
		}
	}
	return vertical;
}

function mask({
	phase,
	row,
	opening,
}: {
	phase: number;
	row: number;
	opening: boolean;
}) {
	if (phase > 0.2 && phase <= 0.8) return Math.abs(phase - 0.5) / 0.3;
	if (phase <= 0.1 || (phase > 0.8 && phase <= 0.9)) return 0;
	const firstSweep = phase <= 0.2;
	const pos = opening === firstSweep ? 1 - row : row;
	const t = Math.max(0, Math.min(1, (pos - 0.35) / 0.4));
	return t * t * (3 - 2 * t);
}

function composite({
	options,
	phase,
	output,
}: {
	options: FadeOptions;
	phase: number;
	output: Uint8ClampedArray;
}) {
	if (phase <= 0.1 || (phase > 0.8 && phase <= 0.9)) return output;
	const { width, height, variant } = options;
	const blurred = blur(options);
	const xs = sampleAxis({ length: SIZE, count: width });
	const ys = sampleAxis({ length: SIZE, count: height });
	for (let y = 0; y < height; y++) {
		const mix = mask({
			phase,
			row: (y + 0.5) / height,
			opening: variant === "fade-in",
		});
		if (!mix) continue;
		const top = ys.near[y] * SIZE * 3;
		const bottom = ys.far[y] * SIZE * 3;
		const fy = ys.blend[y];
		for (let x = 0; x < width; x++) {
			const p = (y * width + x) * 4;
			for (let c = 0; c < 3; c++) {
				const a = xs.near[x] * 3 + c;
				const b = xs.far[x] * 3 + c;
				const left = blurred[top + a] * (1 - fy) + blurred[bottom + a] * fy;
				const right = blurred[top + b] * (1 - fy) + blurred[bottom + b] * fy;
				const color = left + xs.blend[x] * (right - left);
				output[p + c] += mix * (color - output[p + c]);
			}
		}
	}
	return output;
}

function whiteFade({
	output,
	seconds,
	speed,
}: {
	output: Uint8ClampedArray;
	seconds: number;
	speed: number;
}) {
	// Quantize the shader clock and the normalized color mix before writing RGBA8.
	const f = Math.fround;
	const time = f(f(seconds) * (0.5 + 1.5 * speed));
	if (time >= 3) return output;
	const peak = f(3 * f(0.6));
	const gain = Math.max(0, f((time - peak) / (3 - peak)));
	const white = Math.min(time / peak, 1 - gain);
	const lut = new Uint8ClampedArray(256);
	for (let i = 0; i < lut.length; i++) {
		lut[i] = 255 * f(f(f(i / 255) * gain) + white);
	}
	for (let i = 0; i < output.length; i += 4) {
		output[i] = lut[output[i]];
		output[i + 1] = lut[output[i + 1]];
		output[i + 2] = lut[output[i + 2]];
	}
	return output;
}

export function renderFade({
	variant,
	seconds,
	duration,
	speed = 1 / 3,
	width,
	height,
	input,
}: FadeOptions): Uint8ClampedArray {
	if (
		!Number.isSafeInteger(width) ||
		!Number.isSafeInteger(height) ||
		width < 1 ||
		height < 1 ||
		input.length !== width * height * 4
	) {
		throw new RangeError("Expected an RGBA frame of the specified size");
	}
	if (
		![seconds, duration, speed].every(Number.isFinite) ||
		duration < 0 ||
		speed < 0 ||
		speed > 1
	) {
		throw new RangeError("Invalid effect timing or speed");
	}
	const output = new Uint8ClampedArray(input);
	if (seconds < 0 || seconds >= duration) return output;
	if (variant === "white-in") return whiteFade({ output, seconds, speed });
	const time = seconds * (0.5 + 1.5 * speed);
	const opening = variant === "fade-in";
	if (opening && time >= 3) return output;
	const fadeTime = opening ? time : 3 - time;
	if (fadeTime >= 1.71) {
		const phase = (opening ? time - 1.71 : time) / 1.29;
		return composite({
			options: { variant, seconds, duration, speed, width, height, input },
			phase,
			output,
		});
	}
	const gain = Math.max(0, fadeTime / 1.71) ** 2;
	for (let i = 0; i < output.length; i += 4) {
		output[i] = input[i] * gain;
		output[i + 1] = input[i + 1] * gain;
		output[i + 2] = input[i + 2] * gain;
	}
	return output;
}
