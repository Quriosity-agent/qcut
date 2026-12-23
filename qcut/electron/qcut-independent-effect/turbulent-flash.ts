const f = Math.fround;
function intensityHash({ index }: { index: number }) {
	const x = (index * 1324.2314) % 1,
		y = 1324.1234 % 1;
	const d = x * (y + 22.22) + y * (x + 22.22);
	return ((x + d + (y + d)) * (y + d)) % 1;
}
function expose({
	input,
	frequency,
	depth,
	time,
}: {
	input: Uint8Array;
	frequency: number;
	depth: number;
	time: number;
}) {
	const tick = Math.floor(time * 1.5 * frequency);
	const phase = time % 1,
		blend = phase * phase * (3 - 2 * phase);
	const rand =
		intensityHash({ index: tick }) * (1 - blend) +
		intensityHash({ index: tick + 1 }) * blend;
	const gain = 0.75 ** (Math.min(1.12 * depth, 1.12) - (2 * rand - 1) * depth);
	const pixel = new Uint8ClampedArray(input);
	for (let p = 0; p < pixel.length; p += 4) {
		const gray =
			(input[p] * 0.298 + input[p + 1] * 0.588 + input[p + 2] * 0.114) / 255;
		const factor = 1 + (gain - 1) * Math.min(1, (gray + 0.10981) / 0.22746);
		pixel[p] = input[p] * factor;
		pixel[p + 1] = input[p + 1] * factor;
		pixel[p + 2] = input[p + 2] * factor;
	}
	return new Uint8Array(pixel.buffer);
}

function latticeHash({
	x,
	y,
	scale,
	bias,
	shift,
}: {
	x: number;
	y: number;
	scale: number;
	bias: number;
	shift: number;
}) {
	const u = f(x * scale) % 1,
		v = f(y * scale) % 1;
	const d = f(f(u * f(v + bias)) + v * f(u + bias));
	const a = f(u + d),
		b = f(v + d);
	const sum = f(f(a + shift) + b);
	return [f(sum * b) % 1, f(sum * a) % 1];
}
function gradientGrid({
	columns,
	rows,
	phase,
}: {
	columns: number;
	rows: number;
	phase: number;
}) {
	const grid = new Float32Array(columns * rows * 2);
	for (let y = 0; y < rows; y++)
		for (let x = 0; x < columns; x++) {
			const t = f(
				phase +
					latticeHash({
						x,
						y,
						scale: f(1324.518),
						bias: f(22.541),
						shift: 0,
					})[0]
			);
			const low = Math.floor(t);
			const point = ({ step }: { step: number }) =>
				latticeHash({
					x,
					y,
					scale: f(f(34.532) + step * f(4.412)),
					bias: f(15.434),
					shift: f(0.523),
				});
			const a = point({ step: low }),
				b = point({ step: low + 1 });
			const p = (y * columns + x) * 2;
			for (let c = 0; c < 2; c++)
				grid[p + c] = 2 * (a[c] + (b[c] - a[c]) * (t - low)) - 1;
		}
	return grid;
}

function latticeAxis({
	length,
	spacing,
	reverse,
}: {
	length: number;
	spacing: number;
	reverse: boolean;
}) {
	return Array.from({ length }, (_, i) => {
		const at = (reverse ? length - i - 0.5 : i + 0.5) / spacing;
		const cell = Math.floor(at),
			t = at - cell;
		const weight = t ** 3 * (t * (t * 6 - 15) + 10);
		const derivative = 30 * t * t * (t - 1) ** 2;
		return { cell, t, weight, derivative };
	});
}
export function createTurbulentFlash({
	width,
	height,
	values = [],
}: {
	width: number;
	height: number;
	values?: readonly (number | undefined)[];
}) {
	const [speed, intensity, size = 1, distortion] = values;
	const frequency = speed === undefined ? 20 : speed * 60;
	const depth = intensity === undefined ? 0.35 : intensity * 4;
	const rate = distortion === undefined ? 1 : distortion * 1.5 + 0.5;
	const unit = Math.min(width, height) / 1080;
	const amount = size * 6 * unit;
	const spacing = 100 * unit;
	const columns = Math.ceil(width / spacing) + 1;
	const rows = Math.ceil(height / spacing) + 1;
	const xs = latticeAxis({ length: width, spacing, reverse: false });
	const ys = latticeAxis({ length: height, spacing, reverse: true });
	return ({ input, seconds }: { input: Uint8Array; seconds: number }) => {
		const time = Math.round(seconds * 1e6) / 1e6;
		const layer = expose({ input, time, depth, frequency });
		if (amount === 0) return layer;
		const phase = f(f(time * 200 * rate) * f(0.0111111));
		const grid = gradientGrid({ columns, rows, phase });
		const result = new Uint8ClampedArray(input.length);
		let out = 0;
		for (let j = 0; j < height; j++) {
			const y = ys[j];
			for (let i = 0; i < width; i++) {
				const x = xs[i];
				const a = (y.cell * columns + x.cell) * 2,
					b = a + 2,
					c = a + 2 * columns,
					d = c + 2;
				const va = grid[a] * x.t + grid[a + 1] * y.t;
				const vb = grid[b] * (x.t - 1) + grid[b + 1] * y.t;
				const vc = grid[c] * x.t + grid[c + 1] * (y.t - 1);
				const vd = grid[d] * (x.t - 1) + grid[d + 1] * (y.t - 1);
				const mixed = va - vb - vc + vd;
				const z = x.weight * y.weight;
				const dx =
					grid[a] +
					x.weight * (grid[b] - grid[a]) +
					y.weight * (grid[c] - grid[a]) +
					z * (grid[a] - grid[b] - grid[c] + grid[d]) +
					x.derivative * (y.weight * mixed + vb - va);
				const dy =
					grid[a + 1] +
					x.weight * (grid[b + 1] - grid[a + 1]) +
					y.weight * (grid[c + 1] - grid[a + 1]) +
					z * (grid[a + 1] - grid[b + 1] - grid[c + 1] + grid[d + 1]) +
					y.derivative * (x.weight * mixed + vc - va);
				const col = Math.max(
					0,
					Math.min(width - 1, Math.round((i + dy * amount) * 256) / 256)
				);
				const row = Math.max(
					0,
					Math.min(height - 1, Math.round((j - dx * amount) * 256) / 256)
				);
				const l = Math.floor(col),
					u = Math.floor(row);
				const p = (u * width + l) * 4,
					q = p + (l + 1 < width ? 4 : 0),
					stride = u + 1 < height ? width * 4 : 0;
				for (let k = 0; k < 4; k++) {
					const above =
						layer[p + k] + (layer[q + k] - layer[p + k]) * (col - l);
					const below =
						layer[p + k + stride] +
						(layer[q + k + stride] - layer[p + k + stride]) * (col - l);
					result[out++] = above + (below - above) * (row - u);
				}
			}
		}
		return new Uint8Array(result.buffer);
	};
}
