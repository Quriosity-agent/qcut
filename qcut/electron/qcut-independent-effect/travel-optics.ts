import { sampler } from "./channel-texture.js";
import type { cameraStage } from "./travel-stage.js";
type Turn = Extract<ReturnType<typeof cameraStage>, { kind: "turn-view" }>;
interface Image {
	input: Uint8Array;
	width: number;
	height: number;
}
// A bilinear sample has four fractional channel bits. Writing it to UNORM
// rounds the halfway level towards the midpoint of the byte range.
function turnByte({ value }: { value: number }) {
	return Math.floor(value + (value < 128 ? 17 / 32 : 15 / 32));
}
function projectedAxis({ scale, offset }: { scale: number; offset: number }) {
	const f = Math.fround;
	const lo = f(f(offset) - 10 * f(scale)),
		hi = f(f(offset) + 10 * f(scale));
	// Both triangles extend their shared diagonal by 1e-5 in view space.
	const reciprocal = f(10 / (f(hi + f(1e-5)) - lo));
	return { lo, hi, reciprocal };
}

function filterEdges({ input, width, height, gain }: Image & { gain: number }) {
	const bilinear = sampler({ input, width, height });
	const pixel = ({ x, y, channel }: Parameters<typeof bilinear>[0]) =>
		Math.round(bilinear({ x, y, channel }) * 16) / 16;
	const luma = ({ p }: { p: number }) =>
		input[p] * 0.299 + input[p + 1] * 0.587 + input[p + 2] * 0.114;
	const output = new Uint8ClampedArray(input.length),
		rgb = new Float64Array(3);
	for (let j = 0; j < height; j++) {
		const upper = Math.max(0, j - 1) * width,
			lower = Math.min(height - 1, j + 1) * width;
		for (let i = 0; i < width; i++) {
			const left = Math.max(0, i - 1),
				right = Math.min(width - 1, i + 1);
			const a = luma({ p: (lower + left) * 4 }),
				b = luma({ p: (lower + right) * 4 }),
				c = luma({ p: (upper + left) * 4 }),
				d = luma({ p: (upper + right) * 4 });
			const u = c + d - a - b,
				v = b + d - a - c;
			const n =
				Math.min(Math.abs(u), Math.abs(v)) +
				Math.max((a + b + c + d) / 32, 255 / 128);
			const x = Math.min(8, Math.max(-8, u / n)),
				y = Math.min(8, Math.max(-8, v / n));
			const p = (j * width + i) * 4;
			for (let channel = 0; channel < 3; channel++)
				rgb[channel] =
					0.5 *
					(pixel({ x: i + x / 6, y: j + y / 6, channel }) +
						pixel({ x: i - x / 6, y: j - y / 6, channel }));
			const z = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114;
			let lo = Math.min(a, b, c, d),
				hi = Math.max(a, b, c, d);
			if (z < lo || z > hi) {
				// The extra luminance probe uses UV divided by texture size.
				const sx = (i + 0.5) / width - 0.5,
					sy = height - 0.5 - (1 - (j + 0.5) / height);
				const e =
					pixel({ x: sx, y: sy, channel: 0 }) * 0.299 +
					pixel({ x: sx, y: sy, channel: 1 }) * 0.587 +
					pixel({ x: sx, y: sy, channel: 2 }) * 0.114;
				lo = Math.min(lo, e);
				hi = Math.max(hi, e);
			}
			const narrow = z < lo || z > hi;
			for (let channel = 0; channel < 3; channel++) {
				const k = narrow
					? 0
					: 0.5 *
						(pixel({ x: i + x / 2, y: j + y / 2, channel }) +
							pixel({ x: i - x / 2, y: j - y / 2, channel }));
				const edge = narrow ? rgb[channel] : 0.5 * (rgb[channel] + k);
				output[p + channel] =
					edge < 128 ? Math.floor(edge + 0.5) : Math.ceil(edge - 0.5);
				if (gain !== 1) output[p + channel] *= gain;
			}
		}
	}
	return new Uint8Array(output.buffer);
}
export function correctLens({
	input,
	width,
	height,
	stage,
}: Image & { stage: Turn }) {
	const { x, y, scale, k1, k2, gain } = stage;
	const transformed = new Uint8ClampedArray(input.length);
	const read = sampler({ input, width, height });
	const aspect = Math.fround(width / height);
	const horizontal = projectedAxis({
		scale: Math.fround(scale) * aspect,
		offset: (x - 0.5) * 2 * aspect,
	});
	const vertical = projectedAxis({ scale, offset: (0.5 - y) * 2 });
	for (let row = 0; row < height; row++) {
		const cy = 1 - ((row + 0.5) * 2) / height;
		const v = (cy - vertical.lo) * vertical.reciprocal - 4.5;
		const top = (vertical.hi - cy) * vertical.reciprocal - 4.5;
		for (let col = 0; col < width; col++) {
			const cx = (((col + 0.5) * 2) / width - 1) * aspect;
			const u = (cx - horizontal.lo) * horizontal.reciprocal - 4.5;
			const alternate = u + v > 1;
			const sx =
				(alternate ? 5.5 - (horizontal.hi - cx) * horizontal.reciprocal : u) *
					width -
				0.5;
			const sy = (alternate ? top : 1 - v) * height - 0.5;
			const p = (row * width + col) * 4;
			for (let channel = 0; channel < 3; channel++)
				transformed[p + channel] = turnByte({
					value: read({ x: sx, y: sy, channel }),
				});
		}
	}
	if (k1 === 0) return new Uint8Array(transformed.buffer);
	const lens = sampler({
		input: new Uint8Array(transformed.buffer),
		width,
		height,
	});
	const temp = new Uint8ClampedArray(input.length);
	for (let row = 0; row < height; row++)
		for (let col = 0; col < width; col++) {
			const u = (col + 0.5) / width - 0.5,
				v = (row + 0.5) / height - 0.5;
			const dy = (v * height) / width,
				d = Math.sqrt(u * u + dy * dy),
				z = 1 / (1 + k1 * d + k2 * d * d);
			const sx = (0.5 + u * z) * width - 0.5,
				sy = (0.5 + v * z) * height - 0.5;
			const p = (row * width + col) * 4;
			for (let channel = 0; channel < 3; channel++)
				temp[p + channel] = turnByte({
					value: lens({ x: sx, y: sy, channel }),
				});
		}
	return filterEdges({
		input: new Uint8Array(temp.buffer),
		width,
		height,
		gain,
	});
}
