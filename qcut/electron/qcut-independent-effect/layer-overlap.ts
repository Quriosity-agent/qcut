import { layerGraph, type FrameTime } from "./layer-composition.js";
import { brightnessUniform } from "./layer-brightness.js";
import { flightExposure } from "./layer-flight-exposure.js";
import { layerAnimation } from "./layer-animation.js";
import { gaussianPass } from "./layer-blur.js";
import { layerLayout } from "./layer-layout.js";
import { projectionLayers } from "./layer-projection.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import { LAYER_OVERLAP_PRESETS } from "./layer-overlap-presets.js";
export type OverlapKind = (typeof LAYER_OVERLAP_PRESETS)[number]["kind"];
export function isOverlap(kind: string): kind is OverlapKind {
	return LAYER_OVERLAP_PRESETS.some((p) => p.kind === kind);
}
export function overlapGraph({
	width,
	height,
	animation,
	values: [, size = 0.5],
	stages: [material, exposure, brightness, x, y],
}: Pick<LayerSession, "width" | "height" | "values"> & {
	animation?: Buffer | null;
	stages: readonly Buffer[];
}) {
	const graph = layerGraph({ width, height }),
		track = layerAnimation({ animation });
	const plan = { graph, width, height };
	const project = projectionLayers({ ...plan, bytes: material });
	const layout = layerLayout({ ...plan, animation });
	function center({ id, layer }: { id: number; layer: number }) {
		const { pose, fit, edge, name } = layout.placement({ id });
		const stem = "LumiAnimSeqLoadAndCrop_" + id + "-effect0#";
		const scale =
			id === 816 && name !== "1_1" && name !== "9_16"
				? () => 1.1
				: track({ name: stem + "scale_" + name + "#number" });
		const global =
			id === 47 ? () => 1 : track({ name: stem + "globalScale#number" });
		return graph.place({
			layer,
			fit,
			edge,
			pose: (f) => ({ ...pose, scale: scale(f) * global(f) * size * 2 }),
		});
	}
	function drift({ key, scaleX }: { key: string; scaleX: number }) {
		const py = track({
			name: "LumiLayer_" + key + "#position#vector",
			axis: 1,
		});
		return (f: FrameTime) => ({ y: 1 - py(f) / 256, scaleX });
	}
	function corner({ id, layer }: { id: number; layer: number }) {
		const { pose, fit, edge, name } = layout.placement({ id });
		const key =
			"LumiAnimSeqLoadAndCrop_" + id + "-effect0#position_" + name + "#vector";
		const px = track({ name: key }),
			py = track({ name: key, axis: 1 });
		return graph.place({
			layer,
			fit,
			edge,
			pose: (f) => ({ ...pose, x: px(f), y: py(f) }),
		});
	}
	function light({ layer, level }: { layer: number; level: number }) {
		return graph.stage({
			source: fragment({ bytes: brightness }),
			inputs: { u_inputTexture: layer },
			uniforms: { u_intensity: brightnessUniform({ level }) },
		});
	}
	const soften = ({ layer }: { layer: number }) =>
		gaussianPass({ ...plan, layer, x, y, strength: 10, maximum: 10 });
	const inset = flightExposure({
		graph,
		bytes: exposure,
		layer: center({ id: 662, layer: 0 }),
		exposure: track({ name: "LumiExposure_662-effect1#exposure#number" }),
		correction: track({
			name: "LumiExposure_662-effect1#grayscaleCorrection#number",
		}),
	});
	// The right plate darkens the shared blur. The left one darkens before convolution.
	const soft = soften({ layer: 0 });
	const base = light({ layer: soft, level: 0.74 });
	const mask = project({
		layer: center({ id: 47, layer: -1 }),
		pose: drift({ key: "47-trs", scaleX: 1.1 }),
	});
	const picture = project({
		layer: inset,
		mask,
		base,
		pose: drift({ key: "662-trs-matte-blend", scaleX: 1 }),
	});
	const border = project({
		layer: center({ id: 816, layer: -2 }),
		base: picture,
		pose: drift({ key: "816-trs-blend", scaleX: 1 }),
		blendMode: 1,
	});
	const name = "LumiLayer_249-trs-matte-blend#position#vector";
	const rightX = track({ name }),
		rightY = track({ name, axis: 1 });
	const right = project({
		layer: light({ layer: soft, level: -0.25 }),
		base: border,
		mask: corner({ id: 341, layer: -3 }),
		pose: (f) => ({
			scaleX: 1.23,
			x: rightX(f) / 256 - 1,
			y: 1 - rightY(f) / 256,
		}),
	});
	const trim = graph.blend({
		background: right,
		foreground: corner({ id: 342, layer: -4 }),
	});
	const leftX = track({
			name: "LumiLayer_250-trs-matte-blend#xPosition#number",
		}),
		leftY = track({ name: "LumiLayer_250-trs-matte-blend#yPosition#number" });
	const left = project({
		layer: soften({ layer: light({ layer: 0, level: -0.25 }) }),
		base: trim,
		mask: corner({ id: 489, layer: -3 }),
		pose: (f) => ({
			scaleX: 1.23,
			x: leftX(f) / 256 - 1,
			y: 1 - leftY(f) / 256,
			angle: 13,
		}),
	});
	const result = graph.blend({
		background: left,
		foreground: corner({ id: 491, layer: -4 }),
	});
	graph.stage(sourceOverStage({ layer: result }));
	return graph;
}
export function openOverlap(session: LayerSession & { kind: OverlapKind }) {
	const graph = overlapGraph({
		...session,
		stages: materialStages(session),
		animation: session.data.animation,
	});
	return openLayerSession({
		...session,
		graph,
		timing: { speed: session.values[0] },
		premultiply: { name: "*", rounding: "byte" },
	});
}
