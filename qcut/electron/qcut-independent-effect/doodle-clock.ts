import { seekSeconds } from "./effect-clock.js";
import { ease } from "./seek-keyframes.js";
import { DOODLE } from "./portrait-doodle-preset.js";

// The animation component holds each drawing for four 30 Hz ticks in float32.
const drawingDuration = Math.fround(4 / 30);
const lineStyle = [1, 0, 2, 1, 2, 0, 2, 1, 0, 2, 0, 1, 1, 2, 1];
const lineEntry = [1, 0, 2, 1, 0, 2, 1, 0];
const order = [
	5, 1, 16, 30, 32, 10, 18, 15, 6, 28, 26, 29, 13, 8, 3, 2, 24, 23, 22, 4, 19,
	27, 14, 17, 21, 31, 25, 9, 11, 20, 12, 7,
];
const colors = [
	[0.9882, 0.9686, 0.9843],
	[0.8235, 0.8196, 0.949],
	[0.9804, 0.8863, 0.9294],
	[0.5765, 0.6118, 0.9333],
	[0.9529, 0.7451, 0.8706],
];

export function doodleColors({
	piece,
	brightness,
}: {
	piece: number;
	brightness: number;
}) {
	const bright = brightness > 210;
	const first = bright ? 3 + (piece % 2) : piece % 5;
	const second = bright ? 7 - first : (first + 1) % 5;
	return [...colors[first], ...colors[second]];
}
export function doodleVisible({
	slot,
	count,
	density,
}: {
	slot: number;
	count: number;
	density: number;
}) {
	// Each 16-slot mesh indexes the previous quad, leaving its final slot undrawn.
	if (slot % 16 === 15 || slot >= count - 1) return false;
	return Math.floor((order[slot] * count) / 32) < density * count;
}

const smooth = ({ progress }: { progress: number }) =>
	progress * progress * (3 - 2 * progress);
function bounce({
	progress,
	span,
	peak,
	end,
}: {
	progress: number;
	span: number;
	peak: number;
	end: number;
}) {
	const frame = progress * span;
	if (frame <= 7) return peak * smooth({ progress: frame / 7 });
	return (
		peak +
		(end - peak) *
			smooth({ progress: Math.min(1, (frame - 7) / (span === 16 ? 6 : 4)) })
	);
}

export function doodleClock({
	values,
}: {
	values: readonly (number | undefined)[];
}) {
	if (values.some((v) => v !== undefined && !(v >= 0 && v <= 1)))
		throw new RangeError("Invalid doodle controls.");
	const [
		layout = DOODLE.defaultValue,
		density = DOODLE.secondaryDefault,
		filter = DOODLE.extraControls[0].defaultValue,
		range = DOODLE.extraControls[1].defaultValue,
		speed = DOODLE.extraControls[2].defaultValue,
	] = values;
	const period = 3 - 2 * Math.fround(speed);
	let seed = 0;
	let last = -1;
	return ({ seconds }: { seconds: number }) => {
		const t = seekSeconds({ seconds });
		const phase = (t % period) / period,
			piece = Math.floor(t / period);
		const clamp = (v: number) => Math.max(0, Math.min(1, v));
		const stroke = clamp((phase - 0.2) * 5);
		const entering = clamp((phase - 0.5) * 10);
		const rotating = clamp(((t % 0.6) / 0.6 - 0.6) / 0.4);
		const zooming = clamp(((t % 0.5) / 0.5 - 0.6) / 0.4);
		const fade =
			(2 -
				ease({
					segment: { x1: 0.82, y1: 0.13, x2: 1, y2: 0.83 },
					progress: entering,
				})) *
			(1.1 - 0.1 * entering);
		const rotation = (0.5 - smooth({ progress: rotating })) * (rotating - 0.5);
		const zoom =
			0.98 +
			0.05 *
				(1 -
					ease({
						segment: { x1: 0.61, y1: -0.01, x2: 0.42, y2: 0.98 },
						progress: zooming,
					}));
		const lead = (end: number) =>
			140 / (0.001 + bounce({ progress: entering, span: 16, peak: 138, end }));
		const lineScale =
			100 /
			(0.001 + bounce({ progress: stroke, span: 37, peak: 113, end: 95 })) /
			1.05;
		const refresh = phase < 0.5 || last < 0 || seconds < last;
		if (seconds < last) seed = 0;
		const current = seed;
		// The script sees the previous event until the next mask is sampled.
		if (phase >= 0.4) seed = (piece * 32 + Math.trunc(layout * 100)) % 600;
		last = seconds;
		return {
			piece,
			phase,
			density,
			filter,
			refresh,
			seed: current,
			distance: 4 + Math.floor(range * 16),
			style: lineStyle[piece % lineStyle.length],
			entry: lineEntry[piece % lineEntry.length],
			lineScale,
			sweep: stroke * 2 - 1,
			stamp: [lead(126.333333333), lead(136.282051282), fade, rotation, zoom],
			frame: Math.floor(Math.max(0, t) / drawingDuration + 1e-6) % 4,
		};
	};
}
export type DoodleTime = ReturnType<ReturnType<typeof doodleClock>>;
