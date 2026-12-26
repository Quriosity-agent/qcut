import {
	list,
	numbers,
	readAnimationLiteral,
	table,
	type AnimationValue,
} from "./animation-literal.js";

function invalid(): never {
	throw new Error("Invalid sampled animation.");
}

function channels({ track }: { track: AnimationValue }) {
	if (!Array.isArray(track)) {
		const split = table(track);
		return [numbers(split.x), numbers(split.y)];
	}
	const keys = list(track);
	if (typeof keys[0] === "number") return [numbers(keys)];
	const vectors = keys.map((key) => table(key));
	const axes = vectors[0]?.z === undefined ? ["x", "y"] : ["x", "y", "z"];
	return axes.map((axis) =>
		vectors.map((vector) => {
			const value = vector[axis];
			if (
				typeof value !== "number" ||
				(vector.z !== undefined) !== (axes.length === 3)
			)
				invalid();
			return value;
		})
	);
}

// These exports store a sample per frame, distinct from eased keyframe tables.
export function sampledAnimation({
	text,
	name,
}: {
	text: string;
	name: string;
}) {
	const data = table(readAnimationLiteral({ text, name }));
	const fps = data.frameRate;
	const layer = table(data.layer0);
	const count = layer.frameCount;
	if (
		typeof fps !== "number" ||
		fps <= 0 ||
		fps > 1000 ||
		typeof count !== "number" ||
		!Number.isSafeInteger(count) ||
		count < 1
	)
		invalid();
	return ({ key, dimensions }: { key: string; dimensions: number }) => {
		const tracks = channels({ track: layer[key] });
		if (
			tracks.length !== dimensions ||
			tracks.some((axis) => axis.length !== count)
		)
			invalid();
		return ({ seconds }: { seconds: number }) => {
			if (!Number.isFinite(seconds)) invalid();
			const frame = Math.min(count - 1, Math.max(0, seconds * fps));
			const lo = Math.floor(frame);
			const hi = Math.ceil(frame);
			return tracks.map(
				(axis) => axis[lo] + (axis[hi] - axis[lo]) * (frame - lo)
			);
		};
	};
}
