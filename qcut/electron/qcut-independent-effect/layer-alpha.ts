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

export function premultiplyRgba({ pixels }: { pixels: readonly Buffer[] }) {
	for (const rgba of pixels) {
		for (let i = 0; i < rgba.length; i += 4) {
			const alpha = rgba[i + 3];
			if (alpha === 255) continue;
			for (let j = i; j < i + 3; j++)
				rgba[j] = Math.round((rgba[j] * alpha) / 255);
		}
	}
}
