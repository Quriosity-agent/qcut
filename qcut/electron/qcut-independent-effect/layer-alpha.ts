import { layerShader, type LayerGraph } from "./layer-composition.js";
export function alphaCut({
	graph,
	layer,
	mask,
	inverted = false,
}: {
	graph: LayerGraph;
	layer: number;
	mask: number;
	inverted?: boolean;
}) {
	return graph.stage({
		source: layerShader({
			body: `uniform sampler2D frame,mask;void main(){pixel=texture(frame,vUv)*(${inverted ? "1.-" : ""}texture(mask,vUv).a);}`,
		}),
		inputs: { frame: layer, mask },
		uniforms: {},
	});
}

export function premultiplyRgba({
	pixels,
	rounding = "nearest",
}: {
	pixels: readonly Buffer[];
	rounding?: "nearest" | "byte" | "floor";
}) {
	const round = rounding === "floor" ? Math.floor : Math.round;
	for (const rgba of pixels) {
		for (let i = 0; i < rgba.length; i += 4) {
			const alpha = rgba[i + 3];
			if (alpha === 255) continue;
			for (let j = i; j < i + 3; j++)
				rgba[j] =
					rounding === "byte"
						? (rgba[j] * (alpha + 1)) >> 8
						: round((rgba[j] * alpha) / 255);
		}
	}
}
