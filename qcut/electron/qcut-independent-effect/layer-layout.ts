import {
	numbers,
	readAnimationLiteral,
	table,
	type AnimationTable,
} from "./animation-literal.js";
import type { Pose, LayerGraph } from "./layer-composition.js";

const ratios: Record<string, number> = {
	"1_1": 1,
	"3_4": 0.75,
	"4_3": 4 / 3,
	"9_16": 9 / 16,
	"16_9": 16 / 9,
	"2_1": 2,
	"1.85_1": 1.85,
	"2.35_1": 2.35,
	"5.8": 9 / 19.5,
};

export function nearestAspect({
	aspect,
	choices,
}: {
	aspect: number;
	choices: readonly string[];
}) {
	if (!choices.length || !(aspect > 0) || !Number.isFinite(aspect))
		throw new Error("Invalid layer aspect.");
	let best = "",
		error = Number.POSITIVE_INFINITY;
	for (const name of choices) {
		const delta = Math.abs(ratios[name] - aspect);
		if (delta < error) {
			error = delta;
			best = name;
		}
	}
	if (!best) throw new Error("Missing layer aspect.");
	return best;
}

function scalar({
	fields,
	name,
	fallback,
}: {
	fields: AnimationTable;
	name: string;
	fallback?: number;
}) {
	const value = fields[name] ?? fallback;
	if (typeof value !== "number" || !Number.isFinite(value))
		throw new Error("Invalid layer placement.");
	return value;
}

const fits = ["stretch", "fill", "fit"] as const;
const edges = ["tile", "mirror", "clamp", "empty"] as const;
export function layerLayout({
	animation,
	width,
	height,
	graph,
}: {
	animation?: Buffer | null;
	width: number;
	height: number;
	graph: LayerGraph;
}) {
	if (!animation) throw new Error("Missing layout.");
	const nodes = table(
		readAnimationLiteral({
			text: animation.toString("utf8"),
			name: "ae_attribute",
		})
	);
	function placement({ id }: { id: number }) {
		const suffix = "_" + id + "-effect0";
		const fields = table(
			nodes["LumiAnimSeqLoadAndCrop" + suffix] ??
				nodes["LumiAnimSeqLoadAndCropDeprecated" + suffix]
		);
		const choices = Object.keys(fields)
			.filter((k) => k.startsWith("specify_") && fields[k] === true)
			.map((k) => k.slice(8));
		const name = nearestAspect({ choices, aspect: width / height });
		const key = (field: string) => field + "_" + name;
		const value = (field: string) => scalar({ fields, name: key(field) });
		const [x, y] = numbers(fields[key("position")]);
		const [pivotX, pivotY] = numbers(fields[key("pivot")]);
		const fit = fits[value("cropType")];
		const edge = edges[value("edgeType")];
		if (
			!fit ||
			!edge ||
			x === undefined ||
			y === undefined ||
			pivotX === undefined ||
			pivotY === undefined
		)
			throw new Error("Invalid composition layout.");
		const pose = {
			x,
			y,
			pivotX,
			pivotY,
			angle: value("rotation"),
			scale:
				value("scale") * scalar({ fields, name: "globalScale", fallback: 1 }),
			opacity:
				value("opacity") *
				scalar({ fields, name: "globalOpacity", fallback: 1 }),
		};
		return { name, fit, edge, pose };
	}
	function place({
		id,
		layer,
		overrides,
		scale = 1,
		opacity = 1,
	}: {
		id: number;
		layer: number;
		overrides?: Pose;
		scale?: number;
		opacity?: number;
	}) {
		const { fit, edge, pose } = placement({ id });
		return graph.place({
			layer,
			fit,
			edge,
			pose: {
				...pose,
				scale: pose.scale * scale,
				opacity: pose.opacity * opacity,
				...overrides,
			},
		});
	}
	return { placement, place };
}
