interface Axis {
	near: Int32Array;
	far: Int32Array;
	fraction: Float32Array;
}
function axis({
	size,
	count,
	radius = 0,
	step = 0,
	stride = 4,
}: {
	size: number;
	count: number;
	radius?: number;
	step?: number;
	stride?: number;
}): Axis {
	const taps = radius * 2 + 1;
	const near = new Int32Array(count * taps);
	const far = new Int32Array(count * taps);
	const fraction = new Float32Array(count * taps);
	let p = 0;
	for (let x = 0; x < count; x++) {
		const center = ((x + 0.5) * size) / count - 0.5;
		for (let tap = -radius; tap <= radius; tap++) {
			const u = Math.max(
				0,
				Math.min(size - 1, Math.round((center + step * tap) * 256) / 256)
			);
			const left = Math.floor(u);
			near[p] = left * stride;
			far[p] = Math.min(left + 1, size - 1) * stride;
			fraction[p] = u - left;
			p++;
		}
	}
	return { near, far, fraction };
}

// The texture is sampled before applying gamma. A small sub-byte lookup table
// avoids evaluating a power at every fractional tap.
const linear = Float32Array.from(
	{ length: 255 * 256 + 1 },
	(_, i) => (i / 256) ** 2.2
);
function kernel({ radius }: { radius: number }) {
	const weights = Float64Array.from({ length: radius * 2 + 1 }, (_, k) =>
		Math.exp(-0.5 * (((k - radius) * 3.75) / Math.max(1, radius)) ** 2)
	);
	const sum = weights.reduce((total, w) => total + w, 0);
	return weights.map((w) => w / sum);
}
function convolve({
	src,
	weights,
	axis,
	base,
	dst,
	index,
	output,
	opaque,
}: {
	src: Float32Array | Uint8ClampedArray;
	weights: Float64Array;
	axis: Axis;
	base: number;
	dst: Uint8ClampedArray;
	index: number;
	output: number;
	opaque: boolean;
}) {
	const { near, far, fraction } = axis;
	const start = index * weights.length;
	let r = 0,
		g = 0,
		b = 0,
		a = 0;
	for (let k = 0; k < weights.length; k++) {
		const i = start + k;
		const left = base + near[i],
			right = base + far[i];
		const mix = fraction[i];
		const coeff = weights[k];
		const red = src[left] + (src[right] - src[left]) * mix;
		const green = src[left + 1] + (src[right + 1] - src[left + 1]) * mix;
		const blue = src[left + 2] + (src[right + 2] - src[left + 2]) * mix;
		r += linear[(red * 256 + 0.5) | 0] * coeff;
		g += linear[(green * 256 + 0.5) | 0] * coeff;
		b += linear[(blue * 256 + 0.5) | 0] * coeff;
		if (!opaque) {
			const alpha = src[left + 3] + (src[right + 3] - src[left + 3]) * mix;
			a += linear[(alpha * 256 + 0.5) | 0] * coeff;
		}
	}
	const alpha = opaque ? 255 : a ** (1 / 2.2);
	dst[output] = Math.min(alpha, r ** (1 / 2.2));
	dst[output + 1] = Math.min(alpha, g ** (1 / 2.2));
	dst[output + 2] = Math.min(alpha, b ** (1 / 2.2));
	dst[output + 3] = alpha;
}
function isOpaque({ input }: { input: Uint8Array }) {
	for (let i = 3; i < input.length; i += 4) if (input[i] !== 255) return false;
	return true;
}
export function createGaussian({
	width,
	height,
	values = [],
}: {
	width: number;
	height: number;
	values?: readonly (number | undefined)[];
}) {
	// Without an adjustment event the layer starts at full strength.
	const amount = Math.fround(values[0] ?? 1);
	if (amount === 0)
		return ({ input }: { input: Uint8Array }) => new Uint8Array(input);
	const radius = Math.floor(amount * 72);
	const weights = kernel({ radius });
	const scale = Math.fround(1 - 0.75 * amount);
	const w = Math.max(1, Math.floor(width * scale));
	const h = Math.max(1, Math.floor(height * scale));
	const step = Math.min(width, height) / 720;
	const mid = new Uint8ClampedArray(w * h * 4);
	const blurred = new Uint8ClampedArray(mid.length);
	const row = new Float32Array(width * 4);
	const sourceY = axis({ size: height, count: h, stride: width * 4 });
	const horizontal = axis({ size: width, count: w, radius, step });
	const vertical = axis({
		size: h,
		count: h,
		radius,
		step: (step * h) / height,
		stride: w * 4,
	});
	const finalX = axis({ size: w, count: width });
	const finalY = axis({ size: h, count: height, stride: w * 4 });
	return ({ input }: { input: Uint8Array }) => {
		const opaque = isOpaque({ input });
		for (let y = 0; y < h; y++) {
			const a = sourceY.near[y],
				b = sourceY.far[y],
				v = sourceY.fraction[y];
			for (let i = 0; i < row.length; i++)
				row[i] = input[a + i] + (input[b + i] - input[a + i]) * v;
			for (let x = 0; x < w; x++)
				convolve({
					opaque,
					src: row,
					weights,
					axis: horizontal,
					base: 0,
					dst: mid,
					index: x,
					output: (y * w + x) * 4,
				});
		}
		for (let y = 0; y < h; y++)
			for (let x = 0; x < w; x++)
				convolve({
					opaque,
					src: mid,
					weights,
					axis: vertical,
					base: x * 4,
					dst: blurred,
					index: y,
					output: (y * w + x) * 4,
				});
		const out = new Uint8ClampedArray(input.length);
		let p = 0;
		for (let y = 0; y < height; y++) {
			const a = finalY.near[y],
				b = finalY.far[y],
				v = finalY.fraction[y];
			for (let x = 0; x < width; x++) {
				const l = finalX.near[x],
					r = finalX.far[x],
					u = finalX.fraction[x];
				for (let c = 0; c < 4; c++) {
					const first = blurred[a + l + c] * (1 - u) + blurred[a + r + c] * u;
					const last = blurred[b + l + c] * (1 - u) + blurred[b + r + c] * u;
					out[p++] = first + (last - first) * v;
				}
			}
		}
		return new Uint8Array(out.buffer);
	};
}
