import { sampler } from "./channel-texture.js";
export type PulseKind = "shake-flash" | "vertical-pulse";
interface Plane {
	width: number;
	height: number;
	input: Uint8Array;
}
interface Settings {
	width: number;
	height: number;
	kind: PulseKind;
	values?: readonly (number | undefined)[];
}
// Normalized vertical displacement and exposure over the active 30 ticks.
const flashKeys = [
	[0.0, 0.0],
	[9.2786e-5, 0.004921016],
	[0.000397547, 0.020774024],
	[0.00096128, 0.049605323],
	[0.001838295, 0.09425752],
	[0.003113742, 0.158909785],
	[0.004929398, 0.250227534],
	[0.007552081, 0.380296667],
	[0.011608849, 0.576983506],
	[0.021959459, 1.0],
	[0.014577036, 0.859503817],
	[0.011305123, 0.743698641],
	[0.008984931, 0.643022708],
	[0.007187154, 0.55408238],
	[0.005741722, 0.474936428],
	[0.004561068, 0.404287858],
	[0.003583862, 0.341193366],
	[0.002770978, 0.284928564],
	[0.002098066, 0.234915617],
	[0.001543897, 0.190680417],
	[0.001091511, 0.151825402],
	[0.00072959, 0.118011371],
	[0.000449465, 0.08894479],
	[0.000243508, 0.064368642],
	[0.00010442, 0.044055629],
	[2.5267e-5, 0.027803019],
	[0.0, 0.015428648],
	[0.0, 0.006767773],
	[0.0, 0.001670551],
	[0.0, 0.0],
];
const shakeOffsets = [0, 1.407333, 3.294215, 5.351806, 7.30294];
const shakeWeights = [0.133571, 0.233308, 0.135928, 0.051383, 0.012595];
const verticalWeights = [0, 19, 17, 15, 13, 11, 8, 5, 2];
function filter({
	input,
	width,
	height,
	horizontal = false,
	offset = 0,
	radius = 0,
	mirror = false,
	weights = [1],
	steps,
}: Plane & {
	horizontal?: boolean;
	offset?: number;
	radius?: number;
	mirror?: boolean;
	weights?: number[];
	steps?: number[];
}) {
	if (offset === 0 && radius === 0) return input;
	const output = new Uint8ClampedArray(input);
	const size = horizontal ? width : height,
		stride = horizontal ? 4 : width * 4;
	const count = horizontal ? height : width,
		pitch = horizontal ? width * 4 : 4;
	const total = weights.reduce((x, y) => x + y) * 2 - weights[0];
	const taps = new Float32Array(size);
	const indices = new Int32Array(Math.min(size, weights.length * 4));
	for (let i = 0; i < size; i++) {
		let low = size,
			high = 0;
		for (let d = 1 - weights.length; d < weights.length; d++) {
			const k = Math.abs(d),
				delta = steps ? Math.sign(d) * steps[k] : d;
			const value = i + offset + radius * delta;
			const period = size * 2;
			const coord = mirror
				? size -
					Math.abs(((((value + 0.5) % period) + period) % period) - size) -
					0.5
				: value;
			const x = Math.min(size - 1, Math.max(0, Math.round(coord * 256) / 256));
			const a = Math.floor(x),
				b = Math.ceil(x);
			const w = weights[k] / total;
			taps[a] += w * (1 - x + a);
			taps[b] += w * (x - a);
			low = Math.min(low, a);
			high = Math.max(high, b);
		}
		let used = 0;
		for (let k = low; k <= high; k++) if (taps[k] !== 0) indices[used++] = k;
		for (let j = 0; j < count; j++) {
			const p = j * pitch;
			let r = 0,
				g = 0,
				b = 0;
			for (let ixTap = 0; ixTap < used; ixTap++) {
				const k = indices[ixTap];
				const ix = p + k * stride;
				const w = taps[k];
				r += w * input[ix];
				g += w * input[ix + 1];
				b += w * input[ix + 2];
			}
			const pos = p + i * stride;
			output[pos] = r;
			output[pos + 1] = g;
			output[pos + 2] = b;
		}
		taps.fill(0, low, high + 1);
	}
	return new Uint8Array(output.buffer);
}
function expose({ input, gain }: { input: Uint8Array; gain: number }) {
	if (gain === 1) return input;
	const out = new Uint8ClampedArray(input);
	for (let p = 0; p < input.length; p += 4)
		for (let c = 0; c < 3; c++) out[p + c] *= gain;
	return new Uint8Array(out.buffer);
}
function shake({ width, height, values = [] }: Settings) {
	const [speed = 0.3333333, strength = 1, exposure = 1, range = 1] = values;
	return ({ input, seconds }: { input: Uint8Array; seconds: number }) => {
		const t =
			((((Math.round(seconds * 1e6) / 1e6) * (0.5 + speed * 1.5)) % 1.5) * 88) /
			1.5;
		if (t <= 8 || t >= 38) return new Uint8Array(input);
		const n = Math.floor(t),
			f = t - n;
		const key = ({ col }: { col: number }) =>
			(flashKeys[n - 9]?.[col] ?? 0) * (1 - f) + flashKeys[n - 8][col] * f;
		const offset = key({ col: 0 }) * height * range;
		const gain = 1 + key({ col: 1 }) * 1.5 * exposure;
		const scale = Math.max(0, Math.min((t - 8) / 9, (32 - t) / 15)) ** 2;
		const radius = (scale * strength * Math.min(width, height)) / 720;
		let layer = filter({ input, width, height, offset, mirror: true });
		layer = expose({ input: layer, gain });
		for (const factor of [20, 10, 5, 2.5, -1, -0.5]) {
			layer = filter({
				input: layer,
				width,
				height,
				horizontal: factor < 0,
				radius: radius * Math.abs(factor),
				mirror: true,
				steps: shakeOffsets,
				weights: shakeWeights,
			});
		}
		return layer;
	};
}
function ease({
	pos,
	x1 = 1 / 3,
	y1 = 0,
	x2 = 2 / 3,
	y2 = 1,
}: {
	pos: number;
	x1?: number;
	y1?: number;
	x2?: number;
	y2?: number;
}) {
	let low = 0,
		high = 1;
	const curve = ({ a, b, t }: { a: number; b: number; t: number }) =>
		t * (3 * (1 - t) * ((1 - t) * a + t * b) + t * t);
	for (let i = 0; i < 14; i++) {
		const m = (low + high) * 0.5;
		if (curve({ a: x1, b: x2, t: m }) > pos) high = m;
		else low = m;
	}
	return curve({ a: y1, b: y2, t: (low + high) * 0.5 });
}
function vertical({ width, height, values = [] }: Settings) {
	const [speed, blur = 1, intensity = 1, shift = 1] = values;
	const rate = speed === undefined ? 1 : 0.5 + speed * 1.5;
	const unit = Math.max(width, height) / 1280;
	return ({ input, seconds }: { input: Uint8Array; seconds: number }) => {
		const t = ((Math.round(seconds * 1e6) / 1e6) * 16 * rate) % 38;
		const p = t / 38;
		const y = jump({ t });
		const start = t >= 34 ? 34 : t >= 17 ? 17 : 9;
		const span = start === 34 ? 3 : start === 17 ? 5 : 4;
		const val = t - start;
		const amount =
			val < 0 || val >= 1 + span ? 0 : val < 1 ? val : 1 - (val - 1) / span;
		const pulse =
			amount === 0 ? 0 : ease({ pos: amount, x1: val > 1 ? 1 / 6 : 1 / 3 });
		const dist = 10 * unit * blur * pulse;
		const angle =
			Math.cos(p * p * p * 10) * Math.sin(p * 5) * Math.sin(p * 45 + 1) * 360;
		const rgb = amount * 10 * unit * (shift * 2 - 1);
		const l = amount * (start === 34 ? 2 : 1);
		const gain = 1 + intensity * ((l * 0.263) ** 2.92 + (l * 0.34) ** 0.92);
		const first = filter({
			width,
			height,
			input,
			offset: (-y * height) / 4400,
			radius: dist,
			weights: verticalWeights,
		});
		const soft = filter({
			width,
			height,
			input: first,
			radius: dist * 0.5,
			weights: verticalWeights,
		});
		const source = expose({ input: soft, gain });
		const frame = new Uint8ClampedArray(source);
		const dx = Math.cos(angle) * rgb,
			dy = Math.sin(angle) * rgb;
		const tex = sampler({ width, height, input: source });
		if (rgb !== 0)
			for (let j = 0; j < height; j++)
				for (let i = 0; i < width; i++) {
					const k = (j * width + i) * 4;
					frame[k] = tex({ x: i - dx, y: j + dy, channel: 0 });
					frame[k + 2] = tex({ x: i + dx, y: j - dy, channel: 2 });
				}
		return new Uint8Array(frame.buffer);
	};
}
// Start tick, vertical velocity, incoming and outgoing Bezier influence.
const keys = [
	[2, -971.454, 0.155414, 0.237756],
	[9, -970.514, 0.156383, 0.22162],
	[17, 0, 1 / 3, 1 / 3],
	[25, -1205.458, 0.129722, 0.192087],
	[33, -792.496, 0.181743, 0.241067],
];
function jump({ t }: { t: number }) {
	const curve = keys.find(([start]) => t >= start && t < start + 5);
	if (!curve) return 0;
	const [start, s, a, b] = curve;
	const j = Math.floor(t - start);
	const y = [0, 110, 0, -40, 20, 0];
	const frac = t - start - j;
	const v = y[j + 1] - y[j];
	const u = ease({
		pos: frac,
		x1: j === 2 || j === 3 ? b : 1 / 3,
		y1: j === 2 || j === 3 ? (s * b) / (16 * v) : 0,
		x2: j === 1 ? 1 - a : 2 / 3,
		y2: j === 1 ? 1 - (a * s) / (16 * v) : 1,
	});
	return y[j] + u * v;
}
export function createPulse(settings: Settings) {
	const { width, height } = settings;
	if (
		!Number.isInteger(width) ||
		!Number.isInteger(height) ||
		width < 1 ||
		height < 1
	)
		throw new RangeError("Invalid pulse effect dimensions.");
	const draw =
		settings.kind === "shake-flash" ? shake(settings) : vertical(settings);
	return ({ input, seconds }: { input: Uint8Array; seconds: number }) => {
		if (
			!Number.isFinite(seconds) ||
			seconds < 0 ||
			input.length !== width * height * 4
		)
			throw new RangeError("Invalid pulse frame.");
		return draw({ input, seconds });
	};
}
