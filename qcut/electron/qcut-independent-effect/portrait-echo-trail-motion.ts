import { cameraClock } from "./camera-flash-motion.js";
import { seekSeconds } from "./effect-clock.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { landmarkRectangle } from "./face-rectangle.js";
import { ease } from "./seek-keyframes.js";
import type { PORTRAIT_ECHO_TRAILS } from "./portrait-echo-trail-presets.js";

export interface EchoTrailOptions {
	width: number;
	height: number;
	layout: (typeof PORTRAIT_ECHO_TRAILS)[number]["layout"];
	values: readonly (number | undefined)[];
	readFace?: () => FacePropSample | null;
}

const corners = [
	[0, 0],
	[-0.062, -0.064],
	[0.04, -0.02],
	[0, 0],
];
const sides = corners
	.slice(1)
	.map(([x, y], i) => Math.hypot(x - corners[i][0], y - corners[i][1]));
const perimeter = sides.reduce((a, b) => a + b, 0);

function position({ progress }: { progress: number }) {
	let distance = progress * perimeter;
	for (const [i, length] of sides.entries()) {
		if (distance <= length) {
			const [x, y] = corners[i];
			const [nx, ny] = corners[i + 1];
			return [
				0.5 + x + ((nx - x) * distance) / length,
				0.5 + y + ((ny - y) * distance) / length,
			];
		}
		distance -= length;
	}
	return [0.5, 0.5];
}
// The smoothing window starts at screen center and eases across sixteen accepted frames.
const segment = { x1: 0, x2: 1, y1: 0, y2: 1 };
const weights = Array.from({ length: 16 }, (_, i) =>
	ease({ segment, progress: i / 15 })
);
const sum = weights.reduce((a, b) => a + b, 0);
const neutral = { x: 0.5, y: 0.5 };

export function echoTrailSettings({
	layout,
	values,
}: Pick<EchoTrailOptions, "layout" | "values">) {
	if (
		!values.every(
			(v) => v === undefined || (Number.isFinite(v) && v >= 0 && v <= 1)
		)
	)
		throw new RangeError("Invalid shadow controls.");
	const radial = layout === "radial";
	// Before the first slider event each layout keeps its authored scene values.
	const [blur = 1, range = 1, intensity = 1, size = 1, speed = 0] = radial
		? values
		: [values[1] ?? 0, 1, values[0], 1, values[2] ?? 0.498];
	return {
		radial,
		blur,
		range,
		intensity,
		period:
			speed < 0.33
				? 7.5 - 2.5 * (speed / 0.33)
				: 5 - 2.5 * ((speed - 0.33) / (1 - 0.33)),
		shadowScale: (0.85 - 0.15 * intensity) * (1.2 - 0.4 * size),
		blurStep: radial ? 0 : 4 * blur,
		blurInfo: [0.97 + 0.03 * blur, -0.1 * (1 - blur)],
	};
}

export function echoTrailMotion({
	width,
	height,
	readFace,
	period,
	range,
}: Pick<EchoTrailOptions, "width" | "height" | "readFace"> & {
	period: number;
	range: number;
}) {
	if (!readFace) throw new Error("Missing echo trail face reader.");
	const points = Array.from({ length: weights.length }, () => neutral);
	return cameraClock({
		evaluate: ({ seconds, time }) => {
			if (time === 0) points.fill(neutral);
			const face = readFace();
			const pin = face?.points[43];
			const box =
				face && pin
					? landmarkRectangle({ sample: face, width, height, compact: false })
					: null;
			points.shift();
			points.push(
				pin
					? {
							x: Math.fround(pin.x / width),
							y: Math.fround(1 - pin.y / height),
						}
					: neutral
			);
			let x = 0,
				y = 0;
			for (const [i, p] of points.entries()) {
				x += p.x * weights[i];
				y += p.y * weights[i];
			}
			const progress = (seekSeconds({ seconds }) % period) / period;
			return {
				center: [x / sum, y / sum],
				radius: box ? Math.max(box.width, box.height) : 0.3,
				falloff: box
					? [0.4 - 0.2 * range, 0.5 - 0.35 * range]
					: [0.85 * (1 - range), 0.85 - 0.84 * range],
				phase: progress * 2,
				show: Math.min(0.5, Math.abs(Math.sin(progress * Math.PI * 3)) * 0.6),
				position: position({ progress }),
			};
		},
	});
}
