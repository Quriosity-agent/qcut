import { sampler } from "./channel-texture.js";
export function ripple({
	width,
	height,
	time,
	input,
}: {
	width: number;
	height: number;
	time: number;
	input: Uint8Array;
}) {
	if (time <= 0 || time >= 10) return input;
	const sample = sampler({ input, width, height });
	const radius = Math.min(time * 1.9, 2);
	const dest = new Uint8ClampedArray(input);
	for (let row = 0; row < height; row++) {
		const v = row + 0.5 - height / 2;
		for (let col = 0; col < width; col++) {
			const u = col + 0.5 - width / 2;
			const d = (Math.sqrt(u * u + v * v) * 1.6) / height;
			if (d >= 0.6) continue;
			const phase = (radius - d) * Math.PI * 5 - 3;
			const scale =
				0.9 * (0.6 - d) * (phase === 0 ? 1 : Math.sin(phase) / phase);
			for (let c = 0; c < 3; c++)
				dest[(row * width + col) * 4 + c] = sample({
					x: col + u * scale,
					y: row + v * scale,
					channel: c,
				});
		}
	}
	return new Uint8Array(dest.buffer);
}
