import { layerGraph } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { inlineMaterial } from "./scene-inline.js";
import { sceneSide } from "./scene-surface.js";
import { materialStages } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";
import { SCENE_DOTS_PRESETS } from "./scene-dots-presets.js";
export type SceneDotsKind = (typeof SCENE_DOTS_PRESETS)[number]["kind"];
export function isSceneDots(kind: string): kind is SceneDotsKind {
	return SCENE_DOTS_PRESETS.some((p) => p.kind === kind);
}

// Initial scene values differ from the catalog defaults supplied by an explicit adjustment.
export function dotUniforms({
	width,
	height,
	values: [density = 1, radius = 1, size = 1, color = 1],
}: Pick<LayerSession, "width" | "height" | "values">) {
	return {
		uAspectRatio: width / height,
		uDensity: density,
		uRadiusDifference: radius,
		uGlobalSize: size,
		uColorMode: color,
	};
}
export function openSceneDots(session: LayerSession & { kind: SceneDotsKind }) {
	const graph = layerGraph(session);
	const text = materialStages(session)[0].toString("utf8");
	const { source } = inlineMaterial({ text });
	graph.stage({
		width: sceneSide,
		height: sceneSide,
		source,
		inputs: { uTexture: 0 },
		uniforms: dotUniforms(session),
	});
	compositeLastLayer({ graph });
	return openLayerSession({ ...session, graph });
}
