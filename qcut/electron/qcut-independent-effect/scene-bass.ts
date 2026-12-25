import { layerGraph } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { postMaterial } from "./scene-inline.js";
import { sceneGrid, sceneSide } from "./scene-surface.js";
import { materialStages } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";

export function bassGraph({
	width,
	height,
	values,
	data,
}: Pick<LayerSession, "width" | "height" | "values" | "data">) {
	const graph = layerGraph({ width, height });
	const stages = materialStages({ data });
	if (stages.length !== 7) throw new Error("Incomplete bass glitch materials.");
	const [, strength = 0.8, , texture = 0.5, split = 0.3, sharpen = 0.4] =
		values;
	graph.stage({
		width: sceneSide,
		height: sceneSide,
		...sceneGrid(),
		source: postMaterial({
			text: stages[0].toString("utf8"),
			names: ["progress"],
		}),
		inputs: { tDiffuse: 0 },
		sourceAlpha: true,
		uniforms: {
			glitchIntensity: texture * strength,
			colorSplit: split * 0.1 * strength,
			jitterSpeed: (5 + 25 * sharpen) * strength,
			ratio: 1,
		},
		clock: ({ spectrum }) => [spectrum?.[0] ?? 0],
	});
	compositeLastLayer({ graph });
	return graph;
}
export function openBass(session: LayerSession) {
	return openLayerSession({ ...session, graph: bassGraph(session) });
}
