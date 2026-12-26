import {
	type AnimationTable,
	list,
	numbers,
	readAnimationLiteral,
	table,
} from "./animation-literal.js";
import { layerPath } from "./layer-path.js";
import { trackValue } from "./layer-keys.js";
import type { FrameTime } from "./layer-composition.js";

function invalid(): never {
	throw new Error("Invalid composition track.");
}

export function layerAnimation({
	animation,
	trackTable = "ae_keyframes",
	subdivisions,
	endpointsOnly,
	fullRangeOnMiss,
}: {
	animation?: Buffer | null;
	subdivisions?: 10 | 14;
	endpointsOnly?: boolean;
	fullRangeOnMiss?: boolean;
	trackTable?: "ae_keyframes" | "ae_attribute" | "AE";
}) {
	if (!animation) return invalid();
	const tracks = table(
		readAnimationLiteral({
			text: animation.toString("utf8"),
			name: trackTable,
		})
	);
	return layerChannels({
		tracks,
		subdivisions,
		endpointsOnly,
		fullRangeOnMiss,
	});
}

export function layerChannels({
	tracks,
	subdivisions,
	endpointsOnly,
	fullRangeOnMiss,
}: {
	tracks: AnimationTable;
	subdivisions?: 10 | 14;
	endpointsOnly?: boolean;
	fullRangeOnMiss?: boolean;
}) {
	const paths = new Map<unknown, ReturnType<typeof layerPath>>();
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
			const [curve, range, values, kind, mode] = list(segment);
			const type = kind === undefined ? undefined : numbers(kind)[0];
			const interpolation = mode === undefined ? undefined : numbers(mode)[0];
			const handles = numbers(curve);
			const interval = numbers(range);
			const [start, end] = interval;
			const [a, b] = list(values);
			const origin = numbers(a);
			const from = origin[axis];
			const to = numbers(b)[axis];
			if (
				interval.length !== 2 ||
				start < last ||
				end <= start ||
				(handles.length !== 4 && (handles.length !== 12 || axis >= 3)) ||
				from === undefined ||
				to === undefined
			)
				return invalid();
			last = end;
			const [x1, y1, x2, y2] =
				handles.length === 12
					? [
							handles[axis],
							handles[axis + 3],
							handles[axis + 6],
							handles[axis + 9],
						]
					: handles;
			const key = { start, end, from, to, curve: [x1, y1, x2, y2] as const };
			if (endpointsOnly) return key;
			if (interpolation === 0 && (type === 6413 || type === 6415)) {
				const dimensions = type === 6413 ? 3 : 2;
				if (axis >= dimensions || handles.length !== 4) return invalid();
				const path =
					paths.get(segment) ??
					layerPath({
						points: list(values).map(numbers),
						dimensions,
						fullRangeOnMiss,
					});
				paths.set(segment, path);
				return {
					...key,
					sample: ({ progress }: { progress: number }) =>
						path({ axis, progress }),
				};
			}
			return {
				...key,
				hold: interpolation === 2,
				relative: interpolation === 0 && from === to && origin.length === 1,
			};
		});
		const keys = [first, ...rest] as const;
		return ({ time }: Pick<FrameTime, "time">) =>
			trackValue({ keys, time, subdivisions });
	};
}
