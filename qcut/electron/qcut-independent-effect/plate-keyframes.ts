import { ease } from "./camera-path.js";
import { rescalePlate } from "./plate-sampler.js";

export function televisionZoom({ time }: { time: number }) {
	const pivot = 1.916667;
	const middle = 1.59470511788;
	if (time <= 0.25) return 1;
	if (time >= 3) return 5.84;
	const intro = time < pivot;
	const progress = intro
		? (time - 0.25) / (pivot - 0.25)
		: (time - pivot) / (3 - pivot);
	const mix = ease({
		keys: intro
			? [0.413623377, 0, 5 / 6, 0.177930584]
			: [1 / 6, 0.074854112, 0.413419915, 1],
		t: progress,
		iterations: 20,
	});
	return intro ? 1 + (middle - 1) * mix : middle + (5.84 - middle) * mix;
}

export function televisionFrame({
	input,
	front,
	behind,
	time,
	width,
	height,
}: {
	input: Uint8Array;
	front: Uint8Array;
	behind: Uint8Array;
	time: number;
	width: number;
	height: number;
}) {
	const scale = televisionZoom({ time });
	// The matte and bezel are zoomed after cropping. The footage remains fixed.
	const zoom = ({ bitmap }: { bitmap: Uint8Array }) =>
		scale === 1
			? bitmap
			: rescalePlate({
					bitmap,
					width,
					height,
					textureWidth: width,
					textureHeight: height,
					scale,
				});
	const frame = zoom({ bitmap: front });
	const mask = zoom({ bitmap: behind });
	const out = new Uint8Array(input);
	for (let i = 0; i < input.length; i += 4) {
		const mix = mask[i] / 255;
		for (let j = i; j < i + 3; j++)
			out[j] = Math.round(input[j] + mix * (frame[j] - input[j]));
	}
	return out;
}

export function snowExposure({
	input,
	time,
	intensity = 0.5,
}: {
	input: Uint8Array;
	time: number;
	intensity?: number;
}) {
	const ramp = Math.max(0, Math.min(1, (time - 0.791667) / (2.25 - 0.791667)));
	const mix = Math.min(1, ramp * 2 * intensity);
	if (mix <= 0) return input;
	const out = new Uint8ClampedArray(input);
	for (let i = 0; i < input.length; i += 4) {
		const luma = 0.299 * input[i] + 0.587 * input[i + 1] + 0.114 * input[i + 2];
		const gray = Math.round(
			luma + (2 * 0.54039222 - 1) * Math.min(luma, 255 - luma)
		);
		for (let j = i; j < i + 3; j++) out[j] = input[j] + mix * (gray - input[j]);
	}
	return new Uint8Array(out.buffer);
}
