import { sampler } from "./channel-texture.js";
import { interpolatedAxis } from "./raster.js";
import { shutterJitter } from "./rewind.js";
import { correctLens } from "./travel-optics.js";
import { cameraStage, springSamples, type StageKind } from "./travel-stage.js";
interface Image {
	input: Uint8Array;
	width: number;
	height: number;
}
function springBlur({
	input,
	width,
	height,
	amount,
}: Image & { amount: number }) {
	const { w, h, step, weights } = springSamples({ width, height, amount });
	const small = new Uint8ClampedArray(w * h * 4),
		read = sampler({ input, width, height });
	for (let j = 0; j < h; j++)
		for (let i = 0; i < w; i++)
			for (let channel = 0; channel < 3; channel++)
				small[(j * w + i) * 4 + channel] = read({
					x: ((i + 0.5) * width) / w - 0.5,
					y: ((j + 0.5) * height) / h - 0.5,
					channel,
				});
	const tex = sampler({
			input: new Uint8Array(small.buffer),
			width: w,
			height: h,
		}),
		out = new Uint8ClampedArray(input.length);
	for (let j = 0; j < height; j++)
		for (let i = 0; i < width; i++) {
			let r = 0,
				g = 0,
				b = 0,
				sum = 0;
			const x = ((i + 0.5) * w) / width - 0.5;
			for (let k = 1 - weights.length; k < weights.length; k++) {
				const v = (j + 0.5) / height + k * step;
				if (v < 0 || v > 1) continue;
				const weight = weights[Math.abs(k)],
					y = v * h - 0.5;
				r += weight * tex({ x, y, channel: 0 });
				g += weight * tex({ x, y, channel: 1 });
				b += weight * tex({ x, y, channel: 2 });
				sum += weight;
			}
			const p = (j * width + i) * 4;
			out[p] = r / sum;
			out[p + 1] = g / sum;
			out[p + 2] = b / sum;
		}
	return new Uint8Array(out.buffer);
}
export function createExposure({
	width,
	height,
	kind,
	values,
}: {
	width: number;
	height: number;
	kind: StageKind;
	values: readonly (number | undefined)[];
}) {
	const rows = interpolatedAxis({ length: height, other: width, invert: true }),
		cols = interpolatedAxis({ length: width, other: height });
	return ({ input, seconds }: { input: Uint8Array; seconds: number }) => {
		const stage = cameraStage({ width, height, kind, values, seconds });
		if (stage.kind === "shake-view") {
			const { amount, dx, dy } = stage;
			const layer = new Uint8ClampedArray(input.length),
				read = sampler({ input, width, height });
			if (amount !== 0)
				for (let j = 0; j < height; j++)
					for (let i = 0; i < width; i++) {
						const p = (j * width + i) * 4,
							u = (cols[i] - 0.5) * amount,
							v = (rows[j] - 0.5) * amount;
						const count = 160 * (0.9 * Math.hypot(u, v) + 0.1) + 5;
						const jitter = shutterJitter({ x: cols[i], y: rows[j] }) - 0.5;
						let r = input[p],
							g = input[p + 1],
							b = input[p + 2];
						for (let k = 1; k <= count; k++) {
							const t = (k - jitter) / count,
								a = (i + 0.5) / width - u * t,
								d = (j + 0.5) / height + v * t;
							const x = Math.abs(a - 2 * Math.round(a / 2)) * width - 0.5,
								y = Math.abs(d - 2 * Math.round(d / 2)) * height - 0.5;
							r += read({ x, y, channel: 0 });
							g += read({ x, y, channel: 1 });
							b += read({ x, y, channel: 2 });
						}
						const n = Math.floor(count) + 1;
						layer[p] = r / n;
						layer[p + 1] = g / n;
						layer[p + 2] = b / n;
					}
			const shake =
					amount === 0
						? read
						: sampler({ input: new Uint8Array(layer.buffer), width, height }),
				out = new Uint8ClampedArray(input);
			for (let j = 0; j < height; j++)
				for (let i = 0; i < width; i++) {
					const a = (i + 0.5) / width + dx,
						d = (j + 0.5) / height + dy;
					const x = Math.abs(a - 2 * Math.round(a / 2)) * width - 0.5,
						y = Math.abs(d - 2 * Math.round(d / 2)) * height - 0.5;
					for (let channel = 0; channel < 3; channel++)
						out[(j * width + i) * 4 + channel] = shake({ x, y, channel });
				}
			return new Uint8Array(out.buffer);
		}
		const flip = stage.kind === "turn-view";
		const base = flip
			? correctLens({ input, width, height, stage })
			: springBlur({ input, width, height, amount: stage.amount });
		const tex = sampler({ input: base, width, height }),
			out = new Uint8ClampedArray(input),
			rgb = new Float64Array(3);
		// Both still poses land exactly on texel centers across the entire shutter.
		if (
			flip &&
			Math.abs(stage.poses[0].c) === 1 &&
			stage.poses.every(
				({ s, c }) => Math.abs(s) < 1e-12 && c === stage.poses[0].c
			)
		) {
			const reverse = stage.poses[0].c < 0;
			for (let p = 0; p < input.length; p += 4) {
				const source = reverse ? input.length - p - 4 : p;
				out[p] = base[source];
				out[p + 1] = base[source + 1];
				out[p + 2] = base[source + 2];
			}
			return new Uint8Array(out.buffer);
		}
		const u = new Float64Array(6),
			v = new Float64Array(6);
		for (let j = 0; j < height; j++)
			for (let i = 0; i < width; i++) {
				const x = cols[i],
					y = rows[j],
					p = (j * width + i) * 4;
				for (let a = 0; a < 6; a++) {
					const q = stage.poses[a];
					u[a] = 0.5 + (x - q.x) * q.c - ((y - q.y) * q.s * height) / width;
					v[a] = 0.5 + ((x - q.x) * q.s * width) / height + (y - q.y) * q.c;
				}
				const d = Math.min(1, 5 * Math.hypot(u[5] - u[0], v[5] - v[0])),
					count = Math.floor(12 + 12 * d * d * (3 - 2 * d));
				rgb.fill(0);
				let valid = 0;
				for (let a = 0; a < count; a++) {
					const pos =
						5 *
						(a / (count - 1) +
							(shutterJitter({ x: Math.fround(x + a), y: Math.fround(y * a) }) -
								0.5) /
								count);
					const m = Math.max(0, Math.min(4, Math.floor(pos)));
					const tx = u[m] + (u[m + 1] - u[m]) * (pos - m),
						ty = v[m] + (v[m + 1] - v[m]) * (pos - m);
					if (flip && (tx < 0 || ty < 0 || tx > 1 || ty > 1)) continue;
					valid++;
					const sx = Math.abs(tx - 2 * Math.round(tx / 2)) * width - 0.5,
						sy = (1 - Math.abs(ty - 2 * Math.round(ty / 2))) * height - 0.5;
					for (let channel = 0; channel < 3; channel++)
						rgb[channel] += tex({ x: sx, y: sy, channel });
				}
				// The uncovered corners composite against the untransformed frame.
				for (let c = 0; c < 3; c++) {
					out[p + c] = rgb[c] / count;
					out[p + c] = flip
						? out[p + c] + (1 - valid / count) * input[p + c]
						: stage.gain * out[p + c];
				}
			}
		return new Uint8Array(out.buffer);
	};
}
