import { cameraClock, cameraTracks } from "./camera-flash-motion.js";
import { seekSeconds } from "./effect-clock.js";
import type { FaceLensOptions } from "./face-lens.js";

const bands = [
	{
		start: 3,
		end: 19,
		ramp: 3,
		stop: 19,
		fade: 18,
		high: 500,
		low: 200,
		blur: 230,
		min: 110,
		dx: -0.75,
		dy: 0.8,
		cx: 20.357,
		cy: -3.039,
	},
	{
		start: 19,
		end: 33,
		ramp: 18,
		stop: 32,
		fade: 32,
		high: 430,
		low: 250,
		blur: 220,
		min: 110,
		dx: -0.1,
		dy: 1,
		cx: 21.732,
		cy: -1.121,
	},
	{
		start: 33,
		end: 47,
		ramp: 32,
		stop: 46,
		fade: 46,
		high: 450,
		low: 150,
		blur: 220,
		min: 110,
		dx: -1,
		dy: -0.01,
		cx: 28.923,
		cy: -0.783,
	},
	{
		start: 47,
		end: 61,
		ramp: 46,
		stop: 57,
		fade: 56,
		high: 450,
		low: 150,
		blur: 220,
		min: 120,
		dx: -0.05,
		dy: -1,
		cx: 11.978,
		cy: 16.506,
	},
];

interface Anchor {
	x: number;
	y: number;
}

export function leakMotion({
	width,
	height,
	values,
	script,
	readFocus,
}: Omit<FaceLensOptions, "profile" | "shaders" | "frameRate">) {
	const { vw, vh, curves } = cameraTracks({
		width,
		height,
		values,
		animation: script,
	});
	const [primary, secondary, field, scale, opacity, threshold, brightness] =
		curves({
			name: "AE",
			iterations: 8,
			tracks: [
				"Position_1",
				"Position_2",
				"FOV",
				"Scale",
				"Opacity",
				"Light_Threshold",
				"Light_GlowIntensity",
			],
		});
	const [rate = 0.5, motion = 0, glow = 0.5, size = 1 / 3] = values;
	const speed = rate <= 0.5 ? 0.5 + rate : 2 * rate;
	const extent = 3 * size;
	const anchors: Anchor[] = [];
	let last: Anchor | undefined;
	let fadeStart = 0;
	return cameraClock({
		evaluate: ({ seconds }) => {
			const point = {
				seconds: ((seekSeconds({ seconds }) * speed) % 3) + 0.0001,
			};
			const frame = 30 * point.seconds;
			const [x1, y1] = primary(point);
			const [x2, y2] = secondary(point);
			const mx = (x1 + 462 + x2 - 540) * motion;
			const my = (-y1 - 806 - y2 + 720) * motion;
			const box = readFocus?.();
			if (frame < 0.9) {
				anchors.length = 0;
				last = undefined;
			} else if (box) {
				last = { x: box.x + box.width * 0.5, y: box.y + box.height * 0.5 };
			}
			const slot = bands.findIndex((b) => frame >= b.start && frame < b.end);
			const band = bands[slot];
			let mask = [-10000, 0, -10000, 1, 10, 1, 1, 1];
			let shift = [0, 0];
			if (band) {
				// Each sweep latches its first available rectangle through occlusions and head motion.
				const anchor = anchors[slot] ?? last ?? { x: band.cx, y: band.cy };
				anchors[slot] = anchor;
				const x = Math.fround(anchor.x),
					y = Math.fround(anchor.y);
				const fraction = (frame - band.ramp) / (band.stop - band.ramp);
				const requested =
					((band.high + (band.low - band.high) * fraction) * extent * vw) /
					1080;
				const softness = (band.blur * extent * vw) / 1080;
				const delta = requested - softness;
				if (delta > band.min) fadeStart = frame;
				const attenuation =
					delta < band.min
						? ((band.fade - frame) / (band.fade - fadeStart)) ** 3 * extent
						: 1;
				const strength = size > 0.7 && frame < 58 ? (1 - size) * 3.5 : 1;
				mask = [
					x + band.dx,
					y + band.dy,
					x,
					y,
					Math.max(requested, band.min + softness),
					softness,
					attenuation,
					strength,
				];
				shift = [(band.cx * motion - mx) / vw, (band.cy * motion - my) / vh];
			}
			return {
				frame,
				mask,
				shift,
				late: frame > 60,
				moveX: mx / vw,
				moveY: my / vh,
				scale: scale(point)[0] / 100,
				opacity: opacity(point)[0] / 100,
				turn: field(point)[0] / 180,
				threshold: threshold(point)[0] / 100,
				brightness: brightness(point)[0] * glow * 2,
			};
		},
	});
}
