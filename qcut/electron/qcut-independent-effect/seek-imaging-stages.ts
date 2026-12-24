import type { LayerSession } from "./layer-session.js";
import { fragment, type Stage } from "./seek-graph.js";
import {
	list,
	numbers,
	readAnimationLiteral,
	table,
} from "./animation-literal.js";
import { ease } from "./seek-keyframes.js";
export type GraphInputs = Pick<LayerSession, "width" | "height" | "values"> & {
	shaders: readonly Buffer[];
	animation?: Buffer | null;
};
export function animated({ animation }: { animation?: Buffer | null }) {
	if (!animation) throw new Error("Missing imaging animation.");
	const data = table(
		readAnimationLiteral({
			text: animation.toString("utf8"),
			name: "ae_attribute",
		})
	);
	return ({ name, axis = 0 }: { name: string; axis?: number }) => {
		const keys = list(data[name]).map((k) => {
			const [control, range, points] = list(k),
				coords = numbers(control),
				[start, end] = numbers(range),
				[a, b] = list(points).map(numbers);
			const [x1, y1, x2, y2] =
				coords.length === 12
					? [coords[axis], coords[axis + 3], coords[axis + 6], coords[axis + 9]]
					: coords;
			if (
				!a ||
				!b ||
				!(end > start) ||
				!(coords.length === 4 || coords.length === 12) ||
				a[axis] === undefined ||
				b[axis] === undefined
			)
				throw new Error("Invalid imaging track.");
			return { start, end, from: a[axis], to: b[axis], x1, y1, x2, y2 };
		});
		if (!keys.length) throw new Error("No imaging keys.");
		return ({ frame }: { frame: number }) => {
			for (const key of keys) {
				if (frame < key.start) return key.from;
				if (frame >= key.end) continue;
				const u = ease({
					segment: key,
					progress: (frame - key.start) / (key.end - key.start),
				});
				return key.from * (1 - u) + key.to * u;
			}
			return keys[keys.length - 1].to;
		};
	};
}
export function reducedSize({
	width,
	height,
}: Pick<GraphInputs, "width" | "height">) {
	return {
		width: Math.max(1, Math.floor(width * 0.5)),
		height: Math.max(1, Math.floor(height * 0.5)),
	};
}

export function stages({
	width,
	height,
	shaders,
}: Pick<GraphInputs, "width" | "height" | "shaders">) {
	const passes: Stage[] = [];
	const dimensions = [width, height, 1 / width, 1 / height];
	const half = reducedSize({ width, height });
	const stage = ({
		index,
		inputs,
		uniforms = {},
		replace = {},
		reduced = false,
	}: {
		index: number;
		inputs: Stage["inputs"];
		uniforms?: Stage["uniforms"];
		replace?: Record<string, string>;
		reduced?: boolean;
	}) =>
		passes.push({
			source: fragment({ bytes: shaders[index], replace }),
			...(reduced ? half : {}),
			inputs,
			uniforms: { u_ScreenParams: dimensions, ...uniforms },
		});
	return { passes, stage };
}
