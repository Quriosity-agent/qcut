import { sampler } from "./channel-texture.js";
import type { cameraStage } from "./travel-stage.js";
type Turn = Extract<ReturnType<typeof cameraStage>, { kind: "turn-view" }>;
interface Image {
	input: Uint8Array;
	width: number;
	height: number;
}
function filterEdges({ input, width, height, gain }: Image & { gain: number }) {
	const pixel = sampler({ input, width, height });
	const luma = ({ x, y }: { x: number; y: number }) =>
		pixel({ x, y, channel: 0 }) * 0.299 +
		pixel({ x, y, channel: 1 }) * 0.587 +
		pixel({ x, y, channel: 2 }) * 0.114;
	const output = new Uint8ClampedArray(input.length),
		rgb = new Float64Array(3);
	for (let j = 0; j < height; j++)
		for (let i = 0; i < width; i++) {
			const a = luma({ x: i - 1, y: j + 1 }),
				b = luma({ x: i + 1, y: j + 1 }),
				c = luma({ x: i - 1, y: j - 1 }),
				d = luma({ x: i + 1, y: j - 1 });
			// The center luminance probe uses UV divided by texture size.
			const e = luma({
				x: (i + 0.5) / width - 0.5,
				y: height - 0.5 - (1 - (j + 0.5) / height),
			});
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
			const narrow = z < Math.min(a, b, c, d, e) || z > Math.max(a, b, c, d, e);
			for (let channel = 0; channel < 3; channel++) {
				const k =
					0.5 *
					(pixel({ x: i + x / 2, y: j + y / 2, channel }) +
						pixel({ x: i - x / 2, y: j - y / 2, channel }));
				output[p + channel] = narrow ? rgb[channel] : 0.5 * (rgb[channel] + k);
				if (gain !== 1) output[p + channel] *= gain;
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
	for (let row = 0; row < height; row++)
		for (let col = 0; col < width; col++) {
			const u = (((col + 0.5) / width - x) / scale + 0.5) * width - 0.5,
				v = (((row + 0.5) / height - y) / scale + 0.5) * height - 0.5;
			const p = (row * width + col) * 4;
			for (let channel = 0; channel < 3; channel++)
				transformed[p + channel] = read({ x: u, y: v, channel });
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
			const d = Math.hypot(u, (v * height) / width),
				z = 1 / (1 + k1 * d + k2 * d * d);
			const sx = (0.5 + u * z) * width - 0.5,
				sy = (0.5 + v * z) * height - 0.5;
			const p = (row * width + col) * 4;
			for (let channel = 0; channel < 3; channel++)
				temp[p + channel] = lens({ x: sx, y: sy, channel });
		}
	return filterEdges({
		input: new Uint8Array(temp.buffer),
		width,
		height,
		gain,
	});
}
