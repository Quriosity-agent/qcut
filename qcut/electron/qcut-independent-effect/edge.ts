export type EdgeKind = "edge-fluorescence" | "edge-tint";

interface EdgeOptions {
	kind: EdgeKind;
	input: Uint8Array;
	width: number;
	height: number;
	value?: number;
}

function normGrid({
	input,
	width,
	height,
	half,
}: {
	input: Uint8Array;
	width: number;
	height: number;
	half: boolean;
}) {
	const stride = width + 1;
	const count = stride * (height + 1);
	const corner = new Float32Array(count);
	const horizontal = half ? new Float32Array(count) : corner;
	const vertical = half ? new Float32Array(count) : corner;
	for (let y = 0; y <= height; y++) {
		const top = Math.max(y - 1, 0) * width * 4;
		const bottom = Math.min(y, height - 1) * width * 4;
		for (let x = 0; x <= width; x++) {
			const left = Math.max(x - 1, 0) * 4;
			const right = Math.min(x, width - 1) * 4;
			const k = y * stride + x;
			const a = top + left,
				b = top + right,
				c = bottom + left,
				d = bottom + right;
			const r = input[d],
				g = input[d + 1],
				blue = input[d + 2];
			if (!half) {
				corner[k] = Math.sqrt(r * r + g * g + blue * blue);
				continue;
			}
			// Bilinear interpolation precedes RGB length, so each half-pixel grid has its own norms.
			const rx = r + input[c],
				gx = g + input[c + 1],
				bx = blue + input[c + 2];
			const ry = r + input[b],
				gy = g + input[b + 1],
				by = blue + input[b + 2];
			const rc = rx + input[a] + input[b],
				gc = gx + input[a + 1] + input[b + 1],
				bc = bx + input[a + 2] + input[b + 2];
			horizontal[k] = Math.sqrt(rx * rx + gx * gx + bx * bx) * 0.5;
			vertical[k] = Math.sqrt(ry * ry + gy * gy + by * by) * 0.5;
			corner[k] = Math.sqrt(rc * rc + gc * gc + bc * bc) * 0.25;
		}
	}
	return { corner, horizontal, vertical, stride };
}

function edgeMap({ width, height, input, kind, value = 1 }: EdgeOptions) {
	const half = kind === "edge-fluorescence";
	const { corner, horizontal, vertical, stride } = normGrid({
		input,
		width,
		height,
		half,
	});
	const gain = ((value + 0.01) * (half ? 1.3 : 1)) / 510;
	const margin = half ? 2 : 4;
	const far = half ? 3 : 4;
	const result = new Uint8ClampedArray(width * height);
	for (let y = 0; y < height; y++) {
		const up = Math.max(y - margin, 0) * stride;
		const down = Math.min(y + far, height) * stride;
		const center = y * stride;
		for (let x = 0; x < width; x++) {
			const l = Math.max(x - margin, 0),
				r = Math.min(x + far, width);
			const tl = corner[up + l],
				tr = corner[up + r],
				bl = corner[down + l],
				br = corner[down + r];
			const sx =
				tl -
				tr +
				(bl - br) +
				2 * (horizontal[center + l] - horizontal[center + r]);
			const sy =
				tl - bl + (tr - br) + 2 * (vertical[up + x] - vertical[down + x]);
			const xx = sx * sx,
				yy = sy * sy;
			result[y * width + x] = gain * Math.sqrt(xx * xx + yy * yy);
		}
	}
	return result;
}

function weights({
	size,
	target,
	offset = 0,
}: {
	size: number;
	target: number;
	offset?: number;
}) {
	const step = size / target;
	const lo = new Int32Array(target);
	const hi = new Int32Array(target);
	const mix = new Float32Array(target);
	for (let i = 0; i < target; i++) {
		const t = Math.min(size - 1, Math.max(0, (i + offset + 0.5) * step - 0.5));
		lo[i] = Math.floor(t);
		hi[i] = Math.min(size - 1, lo[i] + 1);
		mix[i] = Math.round(256 * (t - lo[i])) / 256;
	}
	return { lo, hi, mix };
}

function blurredEdges({
	raw,
	width,
	height,
}: {
	raw: Uint8ClampedArray;
	width: number;
	height: number;
}) {
	const w = Math.max(1, Math.floor(width * 0.75)),
		h = Math.max(1, Math.floor(height * 0.75));
	const k1 = Math.exp(-1 / 224),
		k2 = k1 * k1,
		divisor = 1 + 2 * (k1 + k2);
	const columns = [-6, -3, 0, 3, 6].map((offset) =>
		weights({ size: width, target: w, offset })
	);
	const kernel = [k2, k1, 1, k1, k2];
	const rows = weights({ size: height, target: h });
	const scratch = new Float32Array(w);
	const pass = new Uint8ClampedArray(w * h);
	const blur = new Uint8ClampedArray(w * h);
	for (let y = 0; y < h; y++) {
		const top = rows.lo[y] * width,
			bottom = rows.hi[y] * width,
			v = rows.mix[y];
		scratch.fill(0);
		for (let tap = 0; tap < 5; tap++) {
			const { lo, hi, mix } = columns[tap];
			for (let x = 0; x < w; x++) {
				const a = lo[x],
					b = hi[x],
					u = mix[x];
				const t = raw[top + a] * (1 - u) + raw[top + b] * u;
				const d = raw[bottom + a] * (1 - u) + raw[bottom + b] * u;
				scratch[x] += (kernel[tap] * Math.round((t + (d - t) * v) * 16)) / 16;
			}
		}
		for (let x = 0; x < w; x++) pass[y * w + x] = scratch[x] / divisor;
	}
	for (let y = 0; y < h; y++) {
		const a = Math.max(0, y - 6) * w,
			b = Math.max(0, y - 3) * w,
			c = y * w,
			d = Math.min(h - 1, y + 3) * w,
			e = Math.min(h - 1, y + 6) * w;
		for (let x = 0; x < w; x++) {
			blur[c + x] =
				(pass[c + x] +
					k1 * (pass[b + x] + pass[d + x]) +
					k2 * (pass[a + x] + pass[e + x])) /
				divisor;
		}
	}
	return { w, h, blur };
}

export function renderEdgeEffect(options: EdgeOptions): Uint8Array {
	const { input, width, height, value = 1, kind } = options;
	if (
		!Number.isSafeInteger(width) ||
		!Number.isSafeInteger(height) ||
		width < 1 ||
		height < 1 ||
		input.length !== width * height * 4
	)
		throw new RangeError("Expected a valid RGBA frame.");
	if (!Number.isFinite(value) || value < 0 || value > 1)
		throw new RangeError("Invalid edge intensity.");
	const raw = edgeMap(options);
	const { w, h, blur } = blurredEdges({ raw, width, height });
	const rows = weights({ size: h, target: height }),
		cols = weights({ size: w, target: width });
	const output = new Uint8ClampedArray(input.length);
	for (let y = 0; y < height; y++) {
		const top = rows.lo[y] * w,
			bottom = rows.hi[y] * w,
			v = rows.mix[y];
		for (let x = 0; x < width; x++) {
			const a = cols.lo[x],
				b = cols.hi[x],
				u = cols.mix[x];
			const t = blur[top + a] * (1 - u) + blur[top + b] * u;
			const d = blur[bottom + a] * (1 - u) + blur[bottom + b] * u;
			const p = y * width + x,
				i = 4 * p;
			const edge = raw[p],
				red = edge + (4.3 * Math.round((t + (d - t) * v) * 16)) / 16;
			if (kind === "edge-tint") {
				output[i] = input[i] + ((255 - input[i]) * red) / 255;
				output[i + 1] = input[i + 1] + ((255 - input[i + 1]) * edge) / 255;
				output[i + 2] = input[i + 2] + ((255 - input[i + 2]) * edge) / 255;
			} else {
				output[i] = red;
				output[i + 1] = edge;
				output[i + 2] = edge;
			}
			output[i + 3] = input[i + 3];
		}
	}
	return new Uint8Array(output.buffer);
}
