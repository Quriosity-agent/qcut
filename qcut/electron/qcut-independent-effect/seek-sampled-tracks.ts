import {
	type AnimationValue,
	list,
	numbers,
	table,
} from "./animation-literal.js";
import { evaluateAnimationSegment } from "./animation-curves.js";

export function sampledAxis({
	samples,
	lag = 0,
}: {
	samples: AnimationValue;
	lag?: 0 | 1;
}) {
	const values = numbers(samples);
	if (!values.length) throw new Error("Empty motion track.");
	return ({ frame }: { frame: number }) => {
		const t = Math.max(0, Math.min(frame, values.length - 1));
		const i = Math.floor(t),
			delta = t - i - lag;
		return values[i] + (values[Math.ceil(t)] - values[i]) * delta;
	};
}

export function sampledPair({ samples }: { samples: AnimationValue }) {
	const { x, y } = table(samples);
	const horizontal = sampledAxis({ samples: x });
	const vertical = sampledAxis({ samples: y });
	return ({ frame }: { frame: number }) => [
		horizontal({ frame }),
		vertical({ frame }),
	];
}

export function relativeKeys({ samples }: { samples: AnimationValue }) {
	let previous = -Infinity;
	const keys = list(samples).map((key) => {
		const [left, right, frame, value] = list(key);
		const incoming = numbers(left),
			outgoing = numbers(right);
		if (
			typeof frame !== "number" ||
			typeof value !== "number" ||
			frame <= previous ||
			incoming.length !== 2 ||
			outgoing.length !== 2
		)
			throw new Error("Invalid relative key.");
		previous = frame;
		return { frame, value, incoming, outgoing };
	});
	if (!keys.length) throw new Error("Missing relative keys.");
	return ({ frame }: { frame: number }) => {
		if (frame <= keys[0].frame) return keys[0].value;
		const index = keys.findIndex((k) => frame < k.frame);
		if (index < 0) return keys[keys.length - 1].value;
		const a = keys[index - 1],
			b = keys[index];
		return evaluateAnimationSegment({
			start: [0, a.value],
			end: [1, b.value],
			outgoing: [a.outgoing[0], a.value + a.outgoing[1]],
			incoming: [1 - b.incoming[0], b.value - b.incoming[1]],
			iterations: 10,
			seconds: (frame - a.frame) / (b.frame - a.frame),
		});
	};
}
