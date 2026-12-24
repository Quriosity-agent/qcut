import { circularBokeh } from "./layer-circular-bokeh.js";
import { LAYER_APERTURE_PRESETS } from "./layer-aperture-presets.js";
import { layerAnimation } from "./layer-animation.js";
import { layerGraph } from "./layer-composition.js";
import { radianceGlow } from "./layer-radiance.js";
import { referenceSize } from "./layer-blur.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { wipe } from "./layer-wipe.js";
import { materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";

export type ApertureKind = (typeof LAYER_APERTURE_PRESETS)[number]["kind"];
export function isAperture(kind: string): kind is ApertureKind {
	return LAYER_APERTURE_PRESETS.some((p) => p.kind === kind);
}
export async function openAperture(
	session: LayerSession & { kind: ApertureKind }
) {
	const { width, height, data, values } = session;
	const [speed] = values;
	const graph = layerGraph(session);
	const stages = materialStages(session);
	const track = layerAnimation(data);
	const plan = { width, height, graph, track, values, materials: stages };
	const glow = radianceGlow({
		...plan,
		layer: 0,
		threshold: 0.05,
		exposure: 1,
		erode: { bytes: stages[3], step: referenceSize(plan) * 0.005 },
	});
	const cut = { ...plan, materials: [stages[4]] };
	const top = wipe({ ...cut, layer: glow, id: "181-effect0", rotation: 0 });
	const middle = wipe({ ...cut, layer: top, id: "181-effect1", rotation: 180 });
	const amount = track({ name: "LumiBokehBlur_189-effect0#sample#number" });
	const result = circularBokeh({
		...plan,
		layer: middle,
		materials: stages.slice(5),
		strength: amount,
		lights: { noise: -1, filter: -2 },
	});
	graph.stage(sourceOverStage({ layer: result }));
	return openLayerSession({
		...session,
		graph,
		timing: { speed, duration: 2.96 },
	});
}
