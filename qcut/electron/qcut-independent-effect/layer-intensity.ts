import type { LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
export function intensityPass({
	graph,
	bytes,
	layer,
	intensity,
}: {
	graph: LayerGraph;
	bytes: Buffer;
	layer: number;
	intensity: number;
}) {
	return graph.stage({
		source: fragment({ bytes }),
		inputs: { u_inputTexture: layer },
		uniforms: { u_intensity: intensity },
	});
}
