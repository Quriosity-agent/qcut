import { sampler } from "./channel-texture.js";
export interface SignalOptions {
	width: number;
	height: number;
	values?: readonly (number | undefined)[];
}
interface Plane {
	input: Uint8Array;
	width: number;
	height: number;
}
export function halfSize({ width, height }: SignalOptions) {
	return {
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
	};
}
export function resizePass({
	source,
	width,
	height,
	offset,
}: {
	source: Plane;
	width: number;
	height: number;
	offset?: (row: number) => number;
}) {
	const sample = sampler(source);
	const out = new Uint8ClampedArray(width * height * 4);
	for (let j = 0; j < height; j++) {
		const y = ((j + 0.5) * source.height) / height - 0.5;
		const move = offset ? offset(1 - (j + 0.5) / height) : 0;
		for (let i = 0; i < width; i++) {
			const x = source.width * ((i + 0.5) / width + move) - 0.5;
			for (let c = 0; c < 3; c++)
				out[(j * width + i) * 4 + c] = sample({ x, y, channel: c });
		}
	}
	return { input: new Uint8Array(out.buffer), width, height };
}
export function halfBlur({
	source,
	weights,
	steps,
}: {
	source: Plane;
	weights: readonly number[];
	steps: readonly number[];
}) {
	const dims = halfSize(source);
	let layer = source;
	for (const horizontal of [true, false]) {
		const out = new Uint8ClampedArray(dims.width * dims.height * 4);
		const sample = sampler(layer);
		const scale = horizontal
			? layer.width / dims.width
			: layer.height / dims.height;
		for (let j = 0; j < dims.height; j++) {
			const y = ((j + 0.5) * layer.height) / dims.height - 0.5;
			for (let i = 0; i < dims.width; i++) {
				const x = ((i + 0.5) * layer.width) / dims.width - 0.5;
				const p = (j * dims.width + i) * 4;
				for (let channel = 0; channel < 3; channel++) {
					let value = sample({ x, y, channel }) * weights[0];
					for (let k = 1; k < weights.length; k++) {
						const d = steps[k] * scale;
						const dx = horizontal ? d : 0,
							dy = horizontal ? 0 : d;
						value +=
							weights[k] *
							(sample({ x: x + dx, y: y + dy, channel }) +
								sample({ x: x - dx, y: y - dy, channel }));
					}
					out[p + channel] = value;
				}
			}
		}
		layer = { ...dims, input: new Uint8Array(out.buffer) };
	}
	return layer;
}
