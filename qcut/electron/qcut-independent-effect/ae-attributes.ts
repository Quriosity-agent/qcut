import {
	list,
	numbers,
	readAnimationLiteral,
	table,
} from "./animation-literal.js";
import { layerChannels } from "./layer-animation.js";

export function attributePlayback({
	duration,
	speed,
}: {
	duration: number;
	speed: number;
}) {
	if (
		!Number.isFinite(duration) ||
		duration <= 0 ||
		!(speed >= 0 && speed <= 1)
	)
		throw new RangeError("Invalid animation interval.");
	const rate = Math.fround(speed);
	const period =
		duration *
		(rate < 0.33 ? 2 - rate / 0.33 : 1 - (0.5 * (rate - 0.33)) / 0.67);
	return ({ seconds }: { seconds: number }) => {
		if (!Number.isFinite(seconds) || seconds < 0)
			throw new RangeError("Invalid animation time.");
		const t = Math.round(seconds * 1e6) / 1e6;
		// Color selection wraps on the exact interval. Keyframes include a 1ms tail.
		return {
			cycle: Math.floor(t / period),
			progress: (t % (period + 0.001)) / (period + 0.001),
		};
	};
}

export function attributeChannels({
	animation,
	name = "ae_attribute",
	subdivisions = 10,
	fromZero = false,
}: {
	animation: Buffer | null | undefined;
	name?: string;
	subdivisions?: 10 | 14;
	fromZero?: boolean;
}) {
	if (!animation) throw new Error("Missing attribute timeline.");
	const tracks = table(
		readAnimationLiteral({ text: animation.toString("utf8"), name })
	);
	let start = fromZero ? 0 : Number.POSITIVE_INFINITY,
		end = Number.NEGATIVE_INFINITY;
	for (const [key, entries] of Object.entries(tracks)) {
		tracks[key] = list(entries).filter((entry) => {
			const part = list(entry);
			const range = numbers(part[1]);
			// Older typed exports omit the default interpolation code.
			if (part.length === 4) part.push([0]);
			if (range.length !== 2 || range[0] > range[1])
				throw new Error("Invalid attribute interval.");
			// Legacy exports insert zero-duration jumps between adjacent segments.
			if (range[0] === range[1]) return false;
			start = Math.min(start, range[0]);
			end = Math.max(end, range[1]);
			return true;
		});
	}
	if (!(end > start)) throw new Error("Empty attribute timeline.");
	const channel = layerChannels({ tracks, subdivisions });
	return {
		channel,
		start,
		end,
		at: ({ progress }: { progress: number }) => {
			if (!Number.isFinite(progress))
				throw new RangeError("Invalid attribute time.");
			return { time: start + (end - start) * progress };
		},
	};
}
