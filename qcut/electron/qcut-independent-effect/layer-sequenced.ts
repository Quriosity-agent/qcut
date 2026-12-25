import { zoomEntrance } from "./layer-zoom-entrance.js";
import { faultEntrance } from "./layer-fault-entrance.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { materialStages } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";
import { LAYER_SEQUENCED_PRESETS } from "./layer-sequenced-presets.js";
import { dynamicTrails } from "./layer-dynamic-trails.js";

export type SequencedKind = (typeof LAYER_SEQUENCED_PRESETS)[number]["kind"];
export function isSequenced(kind: string): kind is SequencedKind {
	return LAYER_SEQUENCED_PRESETS.some((p) => p.kind === kind);
}
export interface SequencePlan {
	width: number;
	height: number;
	graph: LayerGraph;
	values: LayerSession["values"];
	animation?: Buffer | null;
	stages: readonly Buffer[];
}
const builders = {
	"zoom-entrance": zoomEntrance,
	"fault-entrance": faultEntrance,
	"dynamic-trails": dynamicTrails,
};
export function sequencedGraph({
	kind,
	...plan
}: Omit<SequencePlan, "graph"> & { kind: SequencedKind }) {
	const graph = layerGraph(plan);
	const images = builders[kind]({ ...plan, graph });
	compositeLastLayer({ graph });
	return { graph, images };
}
export function openSequenced({
	kind,
	...session
}: LayerSession & { kind: SequencedKind }) {
	return openLayerSession({
		...session,
		...sequencedGraph({
			...session,
			kind,
			animation: session.data.animation,
			stages: materialStages(session),
		}),
	});
}
