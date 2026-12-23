import { interpolatedAxis } from "./raster.js";
import { TRIMMED_CAMERA_PERIOD, ease, cameraPath } from "./camera-path.js";
const f = Math.fround;
const controls = [
	[0.97, 0.97, 0.13, 0.13],
	[0.752346, 0.022591, 0.244323, 0.977309],
	[0.48, 0, 0.04, 1],
	[0.577656, 0, 0.833333, 0.831954],
	[0.166667, 0.163819, 0.451077, 0.987599],
];
const route = [
	[0.5, 0.5],
	[0.5, 0.5],
	[1.325, 0.5],
	[-0.3175, 0.5],
	[1.02849273707, 0.35375],
	[0.5, 0.5],
];
const channelStarts = [0, 0.64, 1.24, 1.84, 2.6, 2.96];
const paths = controls.map((_, j) => {
	const [x, y] = route[j],
		[a, b] = route[j + 1];
	const p = j === 4 ? 1.27768816019622 : x;
	const q = j === 3 ? 0.92584671045867 : j === 4 ? 0.38416988372803 : a;
	return cameraPath({ start: x, end: a, a: p, b: q, y, finishY: b });
});
const tiltKeys = [
	[1, 1e-7, 0.594148878, 1.000000062],
	[1 / 6, 0, 0.04, 0],
	[0.96, 0, 0.04, 1],
	[1 / 6, 0, 5 / 6, 1],
	[1 / 6, 0, 5 / 6, 1],
];
const zoomKeys = [
	[1, -1.37e-7, 0.600817451, 1.000000032],
	[1 / 6, 1 / 6, 0.52, 1],
	[0.48, 0, 0.04, 1],
	[0.891235487, 0.013711328, 0.04, 0],
	[0.891235487, -0.089123634, 0.839236893, 1.000000019],
];
function property({
	t,
	starts,
	keys,
	values,
}: {
	t: number;
	starts: number[];
	keys: number[][];
	values: number[];
}) {
	if (t < starts[0]) return values[0];
	for (let i = 0; i < keys.length; i++) {
		if (t >= starts[i + 1]) continue;
		// Identical endpoints encode a relative offset.
		const flat = values[i] === values[i + 1];
		const amount = ease({
			flat,
			t: (t - starts[i]) / (starts[i + 1] - starts[i]),
			keys: keys[i],
		});
		return values[i] + (flat ? 1 : values[i + 1] - values[i]) * amount;
	}
	return values[values.length - 1];
}
function keyframe({ t }: { t: number }) {
	const tilt = property({
		t,
		starts: [0.04, 0.64, 1.24, 1.84, 2.6, 2.96],
		keys: tiltKeys,
		values: [0, 15, 15, -12, 12, 0],
	});
	const zoom = property({
		t,
		starts: [0, 0.64, 1.24, 1.84, 1.92, 2.96],
		keys: zoomKeys,
		values: [1, 3, 3.1, 3, 3, 1],
	});
	const ix = channelStarts.findIndex((v) => t < v) - 1;
	if (ix < 0) return { tilt, zoom, x: 0.5, y: 0.5 };
	const pos =
		(t - channelStarts[ix]) / (channelStarts[ix + 1] - channelStarts[ix]);
	return {
		tilt,
		zoom,
		...paths[ix]({ factor: ease({ keys: controls[ix], t: pos }) }),
	};
}
export function shutterJitter({ x, y }: { x: number; y: number }) {
	const a = f(x * f(13.517)),
		b = f(y * f(13.517));
	const p = a - Math.floor(a),
		q = b - Math.floor(b);
	const c = f(f(p * f(q + f(22.541))) + q * f(p + f(22.541)));
	const z = f(f(f(p + c) + f(q + c)) * f(q + c));
	return z - Math.floor(z);
}
const lens = 2 * Math.tan((Math.PI * 39.599998474) / 360);
export function rewindPlan({
	width,
	height,
	values = [],
}: {
	width: number;
	height: number;
	values?: readonly (number | undefined)[];
}) {
	const speed = values[0] ?? 1 / 3;
	const cols = interpolatedAxis({ length: width, other: height });
	const rows = interpolatedAxis({ length: height, other: width, invert: true });
	const poses = ({ seconds }: { seconds: number }) => {
		const t =
			((Math.round(seconds * 1e6) / 1e6) * (0.5 + speed * 1.5)) %
			TRIMMED_CAMERA_PERIOD;
		const a = keyframe({ t: t - 0.04 }),
			b = keyframe({ t });
		// Six interpolated camera poses share a 40 ms shutter interval.
		return Array.from({ length: 6 }, (_, j) => {
			const w = 0.75 + j * 0.1;
			const theta = ((a.tilt + (b.tilt - a.tilt) * w) * Math.PI) / 180;
			return {
				x: a.x + (b.x - a.x) * w,
				y: a.y + (b.y - a.y) * w,
				zoom: a.zoom + (b.zoom - a.zoom) * w,
				c: Math.cos(theta),
				s: Math.sin(theta) * lens,
			};
		});
	};
	return { poses, cols, rows };
}
export function createRewind({
	width,
	height,
	values,
}: {
	width: number;
	height: number;
	values?: readonly (number | undefined)[];
}) {
	const { poses, cols, rows } = rewindPlan({ width, height, values });
	return ({ input, seconds }: { input: Uint8Array; seconds: number }) => {
		const samples = poses({ seconds });
		const out = new Uint8ClampedArray(input);
		const u = new Float64Array(6),
			v = new Float64Array(6);
		for (let i = 0; i < width; i++) {
			const x = cols[i];
			for (let j = 0; j < height; j++) {
				const y = rows[j];
				for (let k = 0; k < 6; k++) {
					const z = samples[k];
					// Solve the inverse perspective projection for a plane tilted about Y.
					const dx = (x - z.x) / (z.c + (x - 0.5) * z.s);
					u[k] = dx / z.zoom + 0.5;
					v[k] = (y - z.y - (y - 0.5) * z.s * dx) / z.zoom + 0.5;
				}
				const p = (j * width + i) * 4;
				let r = 0,
					g = 0,
					blue = 0;
				for (let k = 0; k < 24; k++) {
					const pos =
						5 *
						(k / 23 + (shutterJitter({ x: f(k + x), y: f(k * y) }) - 0.5) / 24);
					const ix = Math.max(0, Math.min(4, Math.floor(pos)));
					const ox = u[ix] + (pos - ix) * (u[ix + 1] - u[ix]),
						oy = v[ix] + (pos - ix) * (v[ix + 1] - v[ix]);
					if (ox < 0 || ox > 1 || oy < 0 || oy > 1) {
						r += input[p];
						g += input[p + 1];
						blue += input[p + 2];
						continue;
					}
					const col = Math.min(
						width - 1,
						Math.max(0, Math.round((ox * width - 0.5) * 256) / 256)
					);
					const row = Math.min(
						height - 1,
						Math.max(0, Math.round(((1 - oy) * height - 0.5) * 256) / 256)
					);
					const xi = Math.floor(col),
						yi = Math.floor(row);
					const q = (yi * width + xi) * 4;
					const next = q + (xi + 1 < width ? 4 : 0),
						stride = yi + 1 < height ? width * 4 : 0;
					const sx = col - xi,
						sy = row - yi;
					const aa = (1 - sx) * (1 - sy),
						bb = sx * (1 - sy),
						cc = (1 - sx) * sy,
						dd = sx * sy;
					r +=
						aa * input[q] +
						bb * input[next] +
						cc * input[q + stride] +
						dd * input[next + stride];
					g +=
						aa * input[q + 1] +
						bb * input[next + 1] +
						cc * input[q + stride + 1] +
						dd * input[next + stride + 1];
					blue +=
						aa * input[q + 2] +
						bb * input[next + 2] +
						cc * input[q + stride + 2] +
						dd * input[next + stride + 2];
				}
				out[p] = r / 24;
				out[p + 1] = g / 24;
				out[p + 2] = blue / 24;
			}
		}
		return new Uint8Array(out.buffer);
	};
}
