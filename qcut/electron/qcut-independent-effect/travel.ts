import { sampler } from "./channel-texture.js";
import { TRIMMED_CAMERA_PERIOD, ease } from "./camera-path.js";
import { createRamp } from "./travel-ramp.js";
import { cameraZoom } from "./travel-zoom.js";

import { createPush } from "./travel-push.js";
import { createExposure } from "./travel-exposure.js";
import type { StageKind } from "./travel-stage.js";
export type TravelKind =
	| StageKind
	| "radial-push"
	| "handheld"
	| "impact-push"
	| "ramp-view"
	| "camera-zoom";

function impulse({
	input,
	width,
	height,
	time,
	first,
}: {
	input: Uint8Array;
	width: number;
	height: number;
	time: number;
	first: boolean;
}) {
	const entering = time < 1.08;
	const scaleT = entering ? time / 1.08 : (time - 1.08) / 1.92;
	const scale = ease({
		t: scaleT,
		keys: entering
			? [1, 0.029587387, 0.99, 0.390872507]
			: [0.013729726, 1.139345192, 0.046250475, 0.985376548],
	});
	const zoom = 1 + 0.36 * (entering ? scale : 1 - scale);
	const offsetT = entering ? scaleT : Math.min(1, (time - 1.08) / 0.84);
	const amount =
		offsetT === 1
			? 1
			: ease({ keys: [0.33333333, 0, 0.66666667, 1], t: offsetT });
	const dx = 0.2 * (entering ? -0.01 - 0.07 * amount : -0.08 + 0.05 * amount);
	const dy = 0.2 * (entering ? 0.03 * amount : 0.03 - 0.04 * amount);
	const temp = new Uint8ClampedArray(input.length);
	const sample = sampler({ input, width, height });
	for (let row = 0; row < height; row++) {
		// The source texture has no height on the first native update and clamps to its bottom row.
		const y = first
			? height - 1
			: (row + 0.5 - height / 2) / zoom + height / 2 - 0.5;
		for (let col = 0; col < width; col++) {
			const x = (col + 0.5 - width / 2) / zoom + width / 2 - 0.5;
			const p = (row * width + col) * 4;
			for (let c = 0; c < 3; c++) temp[p + c] = sample({ x, y, channel: c });
		}
	}
	const shifted = sampler({
		input: new Uint8Array(temp.buffer),
		width,
		height,
	});
	const output = new Uint8ClampedArray(input);
	for (let row = 0; row < height; row++) {
		const y = dy * (row + 0.5) * (1 - (row + 0.5) / height);
		for (let col = 0; col < width; col++) {
			const x = dx * (col + 0.5) * (1 - (col + 0.5) / width);
			const p = (row * width + col) * 4;
			output[p] = shifted({ x: col + x, y: row + y, channel: 0 });
			output[p + 1] = temp[p + 1];
			output[p + 2] = shifted({ x: col - x, y: row - y, channel: 2 });
		}
	}
	return new Uint8Array(output.buffer);
}
function handheld({
	input,
	width,
	height,
	time,
}: {
	input: Uint8Array;
	width: number;
	height: number;
	time: number;
}) {
	const z = Math.PI * 0.5 * time;
	const cx = 0.5 * Math.cos(z),
		sx = 0.5 * Math.sin(z),
		cy = 0.32 * Math.cos(z * 1.5),
		sy = 0.32 * Math.sin(z * 1.5),
		cz = 0.18 * Math.cos(z * 2.5),
		sz = 0.18 * Math.sin(z * 2.5);
	const unit = Math.min(width, height) / 1080;
	const tx = 112.5 * unit * (cx + sy + cz),
		ty = 75 * unit * (sx + cy + sz);
	const theta = (((sx + cy + cz) * Math.PI) / 180) * 19.5,
		zoom = 1 + ((sx + sy + cz) * 225) / 1080;
	const a = zoom * Math.cos(theta),
		b = zoom * Math.sin(theta);
	const get = sampler({ input, width, height }),
		output = new Uint8ClampedArray(input);
	for (let row = 0; row < height; row++) {
		const v = row + 0.5 - height / 2 - ty;
		for (let col = 0; col < width; col++) {
			const u = col + 0.5 - width / 2 + tx;
			const px = (a * u + b * v) / width + 0.5,
				py = (a * v - b * u) / height + 0.5;
			const x = Math.abs(px - 2 * Math.round(px / 2)) * width - 0.5,
				y = Math.abs(py - 2 * Math.round(py / 2)) * height - 0.5;
			const p = (row * width + col) * 4;
			for (let c = 0; c < 3; c++) output[p + c] = get({ x, y, channel: c });
		}
	}
	return new Uint8Array(output.buffer);
}
export function createTravel({
	kind,
	width,
	height,
	values = [],
}: {
	kind: TravelKind;
	width: number;
	height: number;
	values?: readonly (number | undefined)[];
}) {
	if (
		!Number.isInteger(width) ||
		!Number.isInteger(height) ||
		width < 1 ||
		height < 1
	)
		throw new RangeError("Invalid camera dimensions.");
	const exposure =
		kind === "turn-view" || kind === "spring-view" || kind === "shake-view"
			? createExposure({ kind, width, height, values })
			: undefined;
	const camera =
		kind === "ramp-view"
			? createRamp({ width, height })
			: kind === "radial-push"
				? createPush({ width, height })
				: undefined;
	const [speed, size = 0, h = 0.5, v = 0.5] = values;
	return ({ input, seconds }: { input: Uint8Array; seconds: number }) => {
		if (
			input.length !== width * height * 4 ||
			!Number.isFinite(seconds) ||
			seconds < 0
		)
			throw new RangeError("Invalid camera frame.");
		if (exposure) return exposure({ input, seconds });
		const elapsed = Math.round(seconds * 1e6) / 1e6;
		// Handheld modulates the continuous wave frequency directly, without the three-second AE loop.
		if (kind === "handheld")
			return handheld({ input, width, height, time: elapsed * (speed ?? 1) });
		const clock = elapsed * (0.5 + 1.5 * (speed ?? 1 / 3));
		if (kind === "impact-push")
			return impulse({
				input,
				width,
				height,
				time: clock % 2.96,
				first: elapsed === 0,
			});
		const time = clock % TRIMMED_CAMERA_PERIOD;
		if (camera) return camera({ input, time });
		return cameraZoom({ input, width, height, time, size, h, v });
	};
}
