import {
	list,
	numbers,
	readAnimationLiteral,
	table,
} from "./animation-literal.js";
import { trackValue } from "./layer-keys.js";
import type { FrameTime } from "./layer-composition.js";

function invalid(): never {
	throw new Error("Invalid composition track.");
}

export function layerAnimation({ animation }: { animation?: Buffer | null }) {
	if (!animation) return invalid();
	const tracks = table(
		readAnimationLiteral({
			text: animation.toString("utf8"),
			name: "ae_keyframes",
		})
	);
	return function channel({ name, axis = 0 }: { name: string; axis?: number }) {
		const segments = list(tracks[name]);
		if (
			!segments.length ||
			segments.length > 4096 ||
			!Number.isSafeInteger(axis) ||
			axis < 0
		)
			return invalid();
		let last = Number.NEGATIVE_INFINITY;
		const [first, ...rest] = segments.map((segment) => {
			const [curve, range, values] = list(segment);
			const handles = numbers(curve);
			const interval = numbers(range);
			const [start, end] = interval;
			const [a, b] = list(values);
			const from = numbers(a)[axis];
			const to = numbers(b)[axis];
			if (
				interval.length !== 2 ||
				start < last ||
				end <= start ||
				handles.length !== 4 ||
				from === undefined ||
				to === undefined
			)
				return invalid();
			last = end;
			const [x1, y1, x2, y2] = handles;
			return { start, end, from, to, curve: [x1, y1, x2, y2] as const };
		});
		const keys = [first, ...rest] as const;
		return ({ time }: Pick<FrameTime, "time">) => trackValue({ keys, time });
	};
}
