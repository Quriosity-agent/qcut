export type DirectionalBlurKind =
	| "vertical-blur"
	| "slant-blur"
	| "blur-open"
	| "blur-close"
	| "motion-blur";
interface Options {
	kind: DirectionalBlurKind;
	width: number;
	height: number;
	value?: number;
	secondaryValue?: number;
}
interface Frame {
	input: Uint8Array;
	seconds: number;
}
interface Tap {
	dx: number;
	dy: number;
	weight: number;
}
const weights = [20, 19, 17, 15, 13, 11, 8, 5, 2];
const verticalWeights = Array.from({ length: 10 }, (_, i) => Math.exp(-i / 8));

function filter({
	width,
	height,
	dx,
	dy,
	kernel,
	truncate = false,
	both = true,
}: Pick<Options, "width" | "height"> & {
	dx: number;
	dy: number;
	kernel: number[];
	truncate?: boolean;
	both?: boolean;
}) {
	const offsets = new Map<string, Tap>();
	// Fold the bilinear taps into a discrete kernel once per pass. Incoming
	// motion samples outside the image are discarded before normalization.
	const entries = Array.from({ length: width }, () => ({
		sum: 0,
		edges: new Map<number, number>(),
	}));
	function add({ x, y, weight }: { x: number; y: number; weight: number }) {
		if (weight === 0) return;
		const key = x + "," + y;
		const tap = offsets.get(key);
		if (tap) tap.weight += weight;
		else offsets.set(key, { dx: x, dy: y, weight });
	}
	for (let i = both ? 1 - kernel.length : 0; i < kernel.length; i++) {
		const x = Math.round(i * dx * 256) / 256,
			y = Math.round(i * dy * 256) / 256;
		const left = Math.floor(x),
			top = Math.floor(y),
			fx = x - left,
			fy = y - top;
		const weight = kernel[Math.abs(i)];
		if (truncate) {
			for (let col = 0; col < width; col++) {
				const u = col + 0.5 + i * dx;
				if (u < -1e-7 || u > width + 1e-7) continue;
				const entry = entries[col];
				entry.sum += weight;
				const a = Math.max(0, Math.min(width - 1, col + left));
				const b = Math.max(0, Math.min(width - 1, col + left + 1));
				entry.edges.set(a, (entry.edges.get(a) ?? 0) + weight * (1 - fx));
				entry.edges.set(b, (entry.edges.get(b) ?? 0) + weight * fx);
			}
			continue;
		}
		add({ x: left, y: top, weight: weight * (1 - fx) * (1 - fy) });
		add({ x: left + 1, y: top, weight: weight * fx * (1 - fy) });
		add({ x: left, y: top + 1, weight: weight * (1 - fx) * fy });
		add({ x: left + 1, y: top + 1, weight: weight * fx * fy });
	}
	const taps = Array.from(offsets.values());
	const total = taps.reduce((sum, tap) => sum + tap.weight, 0);
	const active = truncate
		? Math.max(...entries.map(({ edges }) => edges.size))
		: taps.length;
	const xIndex = new Int32Array(width * active);
	const yIndex = new Int32Array(height * active);
	const coefficients = new Float64Array(width * active);
	for (let row = 0; row < height; row++)
		for (let i = 0; i < active; i++) {
			yIndex[row * active + i] =
				Math.min(height - 1, Math.max(0, row + (truncate ? 0 : taps[i].dy))) *
				4 *
				width;
		}
	for (let col = 0; col < width; col++) {
		let at = col * active;
		if (truncate) {
			const { sum, edges } = entries[col];
			for (const [index, w] of edges) {
				xIndex[at] = 4 * index;
				coefficients[at++] = w / sum;
			}
		} else {
			for (const { dx: shift, weight } of taps) {
				xIndex[at] = 4 * Math.min(width - 1, Math.max(0, col + shift));
				coefficients[at++] = weight / total;
			}
		}
	}
	return ({
		input,
		output,
		source,
		opacity = 1,
	}: {
		input: Uint8Array;
		output: Uint8Array;
		source?: Uint8Array;
		opacity?: number;
	}) => {
		let p = 0;
		for (let y = 0; y < height; y++) {
			let k = 0;
			for (let x = 0; x < width; x++) {
				let red = 0,
					green = 0,
					blue = 0;
				for (let j = 0; j < active; j++) {
					const at = xIndex[k] + yIndex[y * active + j];
					const w = coefficients[k++];
					red += input[at] * w;
					green += input[at + 1] * w;
					blue += input[at + 2] * w;
				}
				if (source) {
					red = source[p] + (red - source[p]) * opacity;
					green = source[p + 1] + (green - source[p + 1]) * opacity;
					blue = source[p + 2] + (blue - source[p + 2]) * opacity;
				}
				output[p] = Math.round(red);
				output[p + 1] = Math.round(green);
				output[p + 2] = Math.round(blue);
				output[p + 3] = input[p + 3];
				p += 4;
			}
		}
	};
}

function motionPasses({ width, height, value }: Options) {
	const range =
		value === undefined ? 100 : Math.abs(200 * Math.fround(value) - 100);
	const radius = Math.ceil(Math.sqrt(range)) || 0.5;
	const interval = range / radius;
	const pass = ({ n, step }: { n: number; step: number }) =>
		filter({
			width,
			height,
			dx: (width * step) / 360,
			dy: 0,
			kernel: Array(Math.min(10, Math.floor(n) + 1) + 1).fill(1),
			truncate: true,
			both: value !== undefined && value > 0.5,
		});
	return {
		first: pass({ n: radius, step: interval }),
		second: pass({ n: Math.ceil(interval), step: 1 }),
	};
}

export function createDirectionalBlur(options: Options) {
	const { kind, width, height, value, secondaryValue } = options;
	const unit = Math.min(width, height) / 720;
	const angle = (secondaryValue ?? 0.25) * Math.PI;
	const distance = (value === undefined ? 2.2 : 3 * value) * unit * 1.25;
	// The seek bridge sends the initial event before the vertical material
	// exists. The packaged step survives even an explicit slider assignment.
	const staticPass =
		kind === "vertical-blur"
			? filter({
					width,
					height,
					dx: 0,
					dy: 2.1 * unit,
					kernel: verticalWeights,
				})
			: kind === "slant-blur"
				? filter({
						width,
						height,
						dx: distance * Math.cos(angle),
						dy: -distance * Math.sin(angle),
						kernel: weights,
					})
				: undefined;
	const motion = kind === "motion-blur" ? motionPasses(options) : undefined;
	const scratch = staticPass ? undefined : new Uint8Array(width * height * 4);
	let step = -1;
	let horizontal: ReturnType<typeof filter> | undefined;
	let vertical: ReturnType<typeof filter> | undefined;
	return ({ input, seconds }: Frame) => {
		if (input.length !== width * height * 4)
			throw new RangeError("Expected an RGBA frame.");
		const output = new Uint8Array(input.length);
		if (staticPass) {
			staticPass({ input, output });
			return output;
		}
		if (!scratch) throw new Error("Missing intermediate blur frame.");
		if (motion) {
			motion.first({ input, output: scratch });
			motion.second({
				input: scratch,
				output,
				source: input,
				opacity: 0.8 * (secondaryValue ?? 1),
			});
			return output;
		}
		const speed = value === undefined ? 1 : 0.5 + 1.5 * value;
		const phase = Math.min(
			1,
			Math.max(0, (Math.round(seconds * 1e6) * speed) / 2e6)
		);
		const distance =
			((kind === "blur-open" ? 1 - phase : phase) *
				(secondaryValue ?? 0.25) *
				10 *
				Math.min(width, height)) /
			1080;
		if (!distance) {
			output.set(input);
			return output;
		}
		if (distance !== step || !horizontal || !vertical) {
			step = distance;
			horizontal = filter({ width, height, dx: step, dy: 0, kernel: weights });
			vertical = filter({ width, height, dx: 0, dy: step, kernel: weights });
		}
		horizontal({ input, output: scratch });
		vertical({ input: scratch, output });
		return output;
	};
}
