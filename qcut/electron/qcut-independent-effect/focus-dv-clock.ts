import {
	type AnimationTable,
	list,
	numbers,
	readAnimationLiteral,
	table,
} from "./animation-literal.js";
import { seekSeconds } from "./effect-clock.js";
import { trackValue } from "./layer-keys.js";

function focusChannel({
	tracks,
	name,
}: {
	tracks: AnimationTable;
	name: string;
}) {
	const track = table(tracks[name]);
	const keys = list(track.k).map(numbers);
	const spans = list(track.s);
	if (spans.length + 1 !== keys.length || !spans.length || spans.length > 64) {
		throw new Error("Invalid focus animation length.");
	}
	const [first, ...rest] = spans.map((span, index) => {
		const handles = table(span);
		const [x1, y1] = numbers(list(handles.o)[0]);
		const [x2, y2] = numbers(list(handles.i)[0]);
		const [start, from] = keys[index];
		const [end, to] = keys[index + 1];
		const duration = end - start;
		const delta = to - from;
		if (
			!(duration > 0) ||
			!delta ||
			![x1, y1, x2, y2].every(Number.isFinite) ||
			x1 < start ||
			x1 > end ||
			x2 < start ||
			x2 > end
		)
			throw new Error("Invalid focus animation segment.");
		return {
			start,
			end,
			from,
			to,
			curve: [
				(x1 - start) / duration,
				(y1 - from) / delta,
				(x2 - start) / duration,
				(y2 - from) / delta,
			] as const,
		};
	});
	const segments = [first, ...rest] as const;
	return ({ time }: { time: number }) =>
		time <= first.start
			? first.from
			: trackValue({ keys: segments, time, subdivisions: 17 });
}

export function focusClock({
	animation,
	intensity = 0,
}: {
	animation?: Buffer | null;
	intensity?: number;
}) {
	if (!animation) throw new Error("Missing focus animation.");
	const tracks = table(
		readAnimationLiteral({ text: animation.toString("utf8"), name: "AE" })
	);
	const focus = focusChannel({ tracks, name: "ADBE Gaussian Blur 2-0001" });
	const motion = focusChannel({ tracks, name: "ADBE Motion Blur-0002" });
	return ({ seconds }: { seconds: number }) => {
		const time = seekSeconds({ seconds });
		const radius = focus({ time });
		return [
			radius * intensity,
			(radius + motion({ time })) * intensity,
			Math.floor((time * 30) % 18000),
		];
	};
}
