import { ease } from "./camera-path.js";
import { sampler } from "./channel-texture.js";
import { interpolatedAxis } from "./raster.js";
import { shutterJitter } from "./rewind.js";

const segments = [
	{
		until: 0.75,
		start: 0,
		end: 0.75,
		keys: [1, -0.007355503, 0.986666667, 0.174470136],
		blurStart: 0.625,
		blurEnd: 0.75,
		blur: 0.5,
	},
	{
		until: 17 / 12,
		start: 0.75,
		end: 1.5,
		keys: [0.22, 1, 0.36, 1],
		blurStart: 1.208333,
		blurEnd: 1.375,
		blur: 0.34,
	},
	{
		until: 13 / 6,
		start: 1.375,
		end: 2.125,
		keys: [0.024706694, 0.476795783, 0.197169647, 0.977813061],
		blurStart: 1.375,
		blurEnd: 1.541667,
		blur: -0.18,
	},
	{
		until: 3,
		start: 2.166667,
		end: 2.958333,
		keys: [0.018161155, 0.207554267, 0, 1.008745648],
		blurStart: 0,
		blurEnd: 0,
		blur: 0,
	},
];
export function pushEnvelope({ time }: { time: number }) {
	// In overlaps the preceding precomposition remains on top until its exclusive end.
	const layer = segments.find(({ until }) => time < until) ?? segments[3];
	const { start, end, keys, blur, blurStart, blurEnd } = layer;
	const t =
		time < start
			? 0
			: time >= end
				? 1
				: ease({ keys, t: (time - start) / (end - start) });
	const scale = layer === segments[3] ? 3 - 2 * t : 1 + 1.4 * t;
	const f =
		time < blurStart
			? 0
			: time >= blurEnd
				? 1
				: ease({
						keys: [0.33333333, 0, 0.66666667, 1],
						t: (time - blurStart) / (blurEnd - blurStart),
					});
	return { scale, amount: blur > 0 ? blur * f : blur * (f - 1) };
}

export function createPush({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	const rows = interpolatedAxis({ length: height, other: width, invert: true }),
		cols = interpolatedAxis({ length: width, other: height });
	return ({ input, time }: { input: Uint8Array; time: number }) => {
		const { scale, amount } = pushEnvelope({ time });
		let image = input;
		if (amount > 0) {
			const sample = sampler({ input, width, height });
			const layer = new Uint8ClampedArray(input.length);
			// Zoom crops the blur layer. Include one extra texel for reconstruction at each edge.
			const x0 = Math.max(0, Math.floor((width - width / scale) / 2) - 1),
				y0 = Math.max(0, Math.floor((height - height / scale) / 2) - 1);
			for (let j = y0; j < height - y0; j++)
				for (let i = x0; i < width - x0; i++) {
					const p = (j * width + i) * 4;
					const dx = (cols[i] - 0.5) * amount,
						dy = (rows[j] - 0.5) * amount;
					const steps = 160 * (0.9 * Math.hypot(dx, dy) + 0.1) + 5;
					const jitter = shutterJitter({ x: cols[i], y: rows[j] }) - 0.5;
					let red = input[p],
						green = input[p + 1],
						blue = input[p + 2];
					for (let k = 1; k <= steps; k++) {
						const f = (k - jitter) / steps,
							x = i - dx * width * f,
							y = j + dy * height * f;
						red += sample({ x, y, channel: 0 });
						green += sample({ x, y, channel: 1 });
						blue += sample({ x, y, channel: 2 });
					}
					const count = Math.floor(steps) + 1;
					layer[p] = red / count;
					layer[p + 1] = green / count;
					layer[p + 2] = blue / count;
				}
			image = new Uint8Array(layer.buffer);
		}
		const output = new Uint8ClampedArray(input),
			read = sampler({ input: image, width, height });
		for (let j = 0; j < height; j++) {
			const y = (j + 0.5 - height / 2) / scale + height / 2 - 0.5;
			for (let i = 0; i < width; i++) {
				const x = (i + 0.5 - width / 2) / scale + width / 2 - 0.5,
					p = (j * width + i) * 4;
				for (let c = 0; c < 3; c++) output[p + c] = read({ x, y, channel: c });
			}
		}
		return new Uint8Array(output.buffer);
	};
}
