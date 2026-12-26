import { ease } from "./camera-path.js";
import { sampler } from "./channel-texture.js";
const moments = [0, 0.5, 1, 1.5, 1.966667, 2.466667, 3];
const pulses = [
	0, 0.233333, 0.5, 0.733333, 1, 1.266667, 1.5, 1.733333, 1.966667, 2.2,
	2.466667, 2.733333, 3,
];
function value({
	time,
	times,
	values,
}: {
	time: number;
	times: number[];
	values: number[];
}) {
	const k = times.findIndex((stop) => time < stop) - 1;
	if (k < 0) return values[0];
	const keys =
		times === pulses && k === 11
			? [0.33333333, 0, 0.666666668, 0.776785713]
			: [0.33333333, 0, 0.66666667, 1];
	const amount = ease({
		keys,
		t: (time - times[k]) / (times[k + 1] - times[k]),
	});
	return values[k] + (values[k + 1] - values[k]) * amount;
}

function blurRows({
	width,
	height,
	amount,
	sourceHeight,
}: {
	width: number;
	height: number;
	amount: number;
	sourceHeight: number;
}) {
	let n = amount <= 10 ? 0.8 * amount : (0.7 * amount + 2) * 0.78;
	if (n < 2) n = Math.round(n);
	const step =
		(amount *
			0.001 *
			Math.max(Math.min(width, height), Math.max(width, height) / 2)) /
		height /
		n;
	const weights = Array.from({ length: Math.floor(n) + 1 }, (_, k) =>
		Math.exp(-0.5 * ((k * step * 3000) / amount) ** 2)
	);
	return Array.from({ length: height }, (_, row) => {
		const taps = new Map<number, number>();
		let sum = 0;
		for (let k = 1 - weights.length; k < weights.length; k++) {
			const v = (row + 0.5) / height + k * step;
			if (v < 0 || v > 1) continue;
			const y = Math.min(
				sourceHeight - 1,
				Math.max(0, Math.round((v * sourceHeight - 0.5) * 256) / 256)
			);
			const top = Math.floor(y),
				q = y - top;
			const weight = weights[Math.abs(k)];
			taps.set(top, (taps.get(top) ?? 0) + weight * (1 - q));
			if (q > 0) taps.set(top + 1, (taps.get(top + 1) ?? 0) + weight * q);
			sum += weight;
		}
		return Array.from(taps, ([y, weight]) => ({
			y,
			// Float uniforms also avoid engine-specific exp rounding on half-byte ties.
			weight: Math.fround((weight * 1.3) / sum),
		}));
	});
}
export function cameraZoom({
	input,
	width,
	height,
	time,
	size,
	h,
	v,
}: {
	input: Uint8Array;
	width: number;
	height: number;
	time: number;
	size: number;
	h: number;
	v: number;
}) {
	const amount = value({
		time,
		times: pulses,
		values: [1, 50, 10, 50, 10, 50, 20, 50, 10, 50, 20, 50, 1],
	});
	const angle =
		(value({ time, times: moments, values: [0, 5.9, 0, -4, 0, 2.7, 0] }) *
			Math.PI) /
		180;
	const scale =
		value({ time, times: moments, values: [1, 1.5, 0.76, 1.5, 0.83, 1.5, 1] }) *
		(1 + size);
	const c = Math.cos(angle),
		s = Math.sin(angle);
	const temp = new Uint8ClampedArray(input.length);
	const read = sampler({ input, width, height });
	for (let row = 0; row < height; row++) {
		const py = (row + 0.5 - height * v) / scale;
		for (let col = 0; col < width; col++) {
			const px = (col + 0.5 - width * h) / scale;
			const u = 0.5 + (c * px + s * py) / width,
				r = 0.5 + (c * py - s * px) / height;
			const x = Math.abs(u - 2 * Math.round(u / 2)) * width - 0.5,
				y = Math.abs(r - 2 * Math.round(r / 2)) * height - 0.5;
			const p = (row * width + col) * 4;
			for (let channel = 0; channel < 3; channel++)
				temp[p + channel] = read({ x, y, channel });
		}
	}
	const ratio = amount <= 10 ? 0.8 : 0.7;
	const w = Math.max(1, Math.floor(ratio * width)),
		z = Math.max(1, Math.floor(ratio * height));
	const image = new Uint8ClampedArray(w * z * 4);
	const zoom = sampler({ input: new Uint8Array(temp.buffer), width, height });
	for (let j = 0; j < z; j++)
		for (let i = 0; i < w; i++) {
			const x = ((i + 0.5) * width) / w - 0.5,
				y = ((j + 0.5) * height) / z - 0.5;
			for (let channel = 0; channel < 3; channel++)
				image[(j * w + i) * 4 + channel] = zoom({ x, y, channel });
		}
	const rows = blurRows({ width, height, amount, sourceHeight: z });
	const output = new Uint8ClampedArray(input);
	for (let col = 0; col < width; col++) {
		const x = Math.min(
			w - 1,
			Math.max(0, Math.round((((col + 0.5) * w) / width - 0.5) * 256) / 256)
		);
		const left = Math.floor(x),
			right = Math.min(w - 1, left + 1),
			q = x - left;
		for (let row = 0; row < height; row++) {
			let red = 0,
				green = 0,
				blue = 0;
			for (const { y, weight } of rows[row]) {
				const a = (y * w + left) * 4,
					b = (y * w + right) * 4;
				red += weight * (image[a] + (image[b] - image[a]) * q);
				green += weight * (image[a + 1] + (image[b + 1] - image[a + 1]) * q);
				blue += weight * (image[a + 2] + (image[b + 2] - image[a + 2]) * q);
			}
			const p = (row * width + col) * 4;
			output[p] = red;
			output[p + 1] = green;
			output[p + 2] = blue;
		}
	}
	return new Uint8Array(output.buffer);
}
