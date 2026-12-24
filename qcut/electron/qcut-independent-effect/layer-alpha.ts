import { layerShader, type LayerGraph } from "./layer-composition.js";
export function alphaCut({
	graph,
	layer,
	mask,
}: {
	graph: LayerGraph;
	layer: number;
	mask: number;
}) {
	return graph.stage({
		source: layerShader({
			body: "uniform sampler2D frame,mask;void main(){pixel=texture(frame,vUv)*texture(mask,vUv).a;}",
		}),
		inputs: { frame: layer, mask },
		uniforms: {},
	});
}
