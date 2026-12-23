export type MotionKind =
	| "ghost-zoom"
	| "chromatic-zoom"
	| "swing"
	| "vertical-roll";

interface MotionSettings {
	kind: MotionKind;
	width: number;
	height: number;
	value?: number;
	secondaryValue?: number;
}

interface MotionFrame {
	input: Uint8Array;
	output: Uint8Array;
	seconds: number;
}

interface SamplerOptions {
	x: number;
	y: number;
	channel: number;
}

function sampler({
	width,
	height,
	input,
}: {
	width: number;
	height: number;
	input: Uint8Array;
}) {
	return ({ x, y, channel }: SamplerOptions) => {
		const px = Math.min(width - 1, Math.max(0, Math.round(x * 256) / 256));
		const py = Math.min(height - 1, Math.max(0, Math.round(y * 256) / 256));
		const i = Math.floor(px);
		const j = Math.floor(py);
		const p = (i + j * width) * 4 + channel;
		const q = p + (i + 1 < width ? 4 : 0);
		const d = j + 1 < height ? width * 4 : 0;
		const a = input[p] + (input[q] - input[p]) * (px - i);
		const b = input[p + d] + (input[q + d] - input[p + d]) * (px - i);
		return a + (b - a) * (py - j);
	};
}

// The ghost is animated on a 16-tick loop. Its final five ticks hold the final scale.
const ghostKeys = [
	[1.084553, 0.411498],
	[1.173257, 0.340743],
	[1.266176, 0.283781],
	[1.363377, 0.237625],
	[1.464923, 0.199993],
	[1.570877, 0.169133],
	[1.6813, 0.143688],
	[1.796254, 0.122599],
	[1.915799, 0.037117],
	[2.039995, 0.02887],
	[2.168901, 0.022595],
	[2.302574, 0.017788],
	[2.302574, 0.01],
];

type FrameContext = MotionSettings & MotionFrame & { time: number };

function ghost({
	input,
	output,
	width,
	height,
	time,
	secondaryValue = 1,
}: FrameContext) {
	const read = sampler({ input, width, height });
	const tick = Math.floor(time * 30) % 16;
	const [scale, weight] = ghostKeys[Math.min(tick, 12)];
	const inv = 1 / (scale * (1 + 0.5 * secondaryValue));
	const cx = (width - 1) / 2;
	const cy = (height - 1) / 2;
	for (let y = 0; y < height; y++) {
		const sy = cy + (y - cy) * inv;
		for (let x = 0; x < width; x++) {
			const sx = cx + (x - cx) * inv;
			for (let channel = 0; channel < 4; channel++) {
				const i = (x + y * width) * 4 + channel;
				const v = read({ x: sx, y: sy, channel });
				output[i] = Math.round(input[i] + weight * (v - input[i]));
			}
		}
	}
}

function pulse({ time }: { time: number }) {
	const t = time / 0.88;
	if (t >= 1) return 0;
	const attack = t < 0.58;
	const s = attack ? t / 0.58 : (t - 0.58) / 0.42;
	const a = attack ? 0.73 : 0.12;
	const b = attack ? 0.83 : 0.76;
	const curve = 3 * s * (1 - s) * ((1 - s) * a + s * b) + s ** 3;
	return attack ? curve : 1 - curve;
}

const bands = [
	{ end: 0.17, zoom: [-0.02, -0.092, -0.2], shift: [0.045, 0.01, -0.05] },
	{ end: 0.418, zoom: [0.109, -0.2, -0.2], shift: [0.048, -0.029, -0.05] },
	{ end: 0.694, zoom: [0.2, -0.2, -0.2], shift: [-0.014, -0.03, -0.05] },
	{ end: 0.82, zoom: [0.2, -0.2, 0], shift: [0.005, -0.03, -0.05] },
	{ end: 1, zoom: [0.2, -0.2, 0], shift: [0.002, 0, -0.1] },
];

function chromatic({
	input,
	output,
	width,
	height,
	time,
	secondaryValue = 1,
}: FrameContext) {
	const p = pulse({ time });
	output.set(input);
	if (p === 0) return;
	const read = sampler({ input, width, height });
	const scale = 1 + 0.4 * p * (0.5 + 1.5 * secondaryValue);
	const cx = (width - 1) * 0.5;
	const cy = (height - 1) * 0.5;
	let band = 0;
	for (let y = 0; y < height; y++) {
		const layer = 0.5 + (y - cy) / (scale * height);
		while (band + 1 < bands.length && layer >= bands[band].end) band++;
		const { zoom, shift } = bands[band];
		for (let channel = 0; channel < 3; channel++) {
			const inv = 1 / (scale * (1 + zoom[channel] * p));
			const sy = cy + (y - cy) * inv;
			const origin = cx + width * shift[channel] * p;
			for (let x = 0; x < width; x++) {
				const i = (x + y * width) * 4 + channel;
				output[i] = Math.round(
					read({ x: origin + (x - cx) * inv, y: sy, channel })
				);
			}
		}
	}
}

const sway = [0, 22, -24, 0, 9, -24, 20, -9, -22, 18.5, 22, -18.5, -9, -22, 9];
const weights = [0.264, 0.16, 0.1, 0.096, 0.18, 0.2];

function swing({
	input,
	output,
	width,
	height,
	time,
	secondaryValue = 0.5,
}: FrameContext) {
	const tick = Math.floor(time * 30) % 30;
	const base = sway[tick] ?? 0;
	if (tick >= 16) {
		output.set(input);
		return;
	}
	const strong = tick >= 5 && tick <= 13;
	const middle = tick >= 8 && tick <= 10;
	const left = strong && !middle ? 74 : 37;
	const inner = strong ? (tick === 8 || tick === 9 ? 28 : 64.8) : 18.5;
	const right = strong ? (middle ? 74 : 56) : 37;
	const outer = strong ? (middle ? 148 : 74) : 56;
	const amount = ((0.5 + secondaryValue) * width) / 1000;
	const offsets = base ? [0, -left, -inner, right, outer, 18.5] : [0];
	const taps = offsets.map((v, index) => {
		const weight = base ? weights[index] : 1;
		const shift = (v + base) * amount;
		const near = new Uint32Array(width);
		const far = new Uint32Array(width);
		const blend = new Float32Array(width);
		for (let x = 0; x < width; x++) {
			const u = (x + 0.5 - width / 2) / 1.05 + width / 2 - 0.5 - shift;
			const sx = Math.min(width - 1, Math.max(0, Math.round(u * 256) / 256));
			const i = Math.floor(sx);
			near[x] = 4 * i;
			far[x] = 4 * Math.min(width - 1, i + 1);
			blend[x] = sx - i;
		}
		return { weight, near, far, blend };
	});
	const sum = new Float32Array(width * 4);
	for (let y = 0; y < height; y++) {
		sum.fill(0);
		const sy =
			Math.round(((y + 0.5 - height / 2) / 1.05 + height / 2 - 0.5) * 256) /
			256;
		const row = Math.floor(sy);
		const start = row * width * 4;
		const down = row + 1 < height ? width * 4 : 0;
		const fy = sy - row;
		for (const { near, far, blend, weight } of taps) {
			for (let x = 0; x < width; x++) {
				for (let c = 0; c < 4; c++) {
					const a = start + near[x] + c;
					const b = start + far[x] + c;
					const top = input[a] + (input[b] - input[a]) * blend[x];
					const bottom =
						input[a + down] + (input[b + down] - input[a + down]) * blend[x];
					sum[x * 4 + c] += weight * (top + (bottom - top) * fy);
				}
			}
		}
		for (let n = 0; n < sum.length; n++)
			output[y * sum.length + n] = Math.round(sum[n]);
	}
}

function rollPhase({ time }: { time: number }) {
	const period = Math.fround(0.6);
	const phase = Math.fround(Math.fround(time) / period);
	const x = (phase - Math.floor(phase) - 0.5) * period;
	if (x < -0.12) return (25 * x + 9) / 42;
	if (x > 0.12) return 2;
	const gap = x < 0 ? 2 / 7 : 1 / (1 + 200 ** 0.12);
	return 2 / (1 + 200 ** -x) + (gap * x) / 0.06;
}

function verticalRoll({ input, output, width, height, time }: FrameContext) {
	const phase = rollPhase({ time });
	const row = width * 4;
	output.set(input);
	if (phase === 2) return;
	for (let y = 0; y < height; y++) {
		const v = ((y + 0.5 + phase * height) % height) - 0.5;
		const sy = Math.min(height - 1, Math.max(0, Math.round(v * 256) / 256));
		const i = Math.floor(sy);
		const a = i * row;
		const b = a + (i + 1 < height ? row : 0);
		for (let x = 0; x < row; x++) {
			if ((x & 3) === 3) continue;
			output[y * row + x] = Math.round(
				input[a + x] + (input[b + x] - input[a + x]) * (sy - i)
			);
		}
	}
}

export function createMotion(options: MotionSettings) {
	const render = {
		"ghost-zoom": ghost,
		"swing": swing,
		"chromatic-zoom": chromatic,
		"vertical-roll": verticalRoll,
	}[options.kind];
	return ({ input, output, seconds }: MotionFrame) => {
		// Native seek timestamps are rounded to microseconds before the 30 Hz key lookup.
		const time =
			(Math.round(seconds * 1e6) / 1e6) * (0.5 + 1.5 * (options.value ?? 0.33));
		render({ ...options, input, output, seconds, time });
		return output;
	};
}
