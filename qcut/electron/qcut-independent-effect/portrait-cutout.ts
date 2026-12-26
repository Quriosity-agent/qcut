import type { LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";

export function portraitCutout({
	graph,
	width,
	height,
	bytes,
	input = 0,
	threshold = 0.5,
	feather = 0.5,
	maskOnly = false,
	maskAlpha = false,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	bytes: Buffer;
	input?: number;
	threshold?: number;
	feather?: number;
	maskOnly?: boolean;
	maskAlpha?: boolean;
}) {
	return graph.stage({
		source: fragment({ bytes }),
		inputs: { u_mask: -1, u_albedo: input, u_contour: 0 },
		uniforms: {
			u_hasBgMask: 1,
			u_maskAlpha: Number(maskAlpha),
			u_outputType: maskOnly ? 0 : 1,
			u_maskColor: [1, 1, 1],
			u_threshold: threshold,
			u_feather: feather,
			u_ScreenParams: screenParams({ width, height }),
		},
	});
}
