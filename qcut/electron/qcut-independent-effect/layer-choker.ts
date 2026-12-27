import type { LayerGraph } from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

export function simpleChoker({
	graph,
	input,
	width,
	height,
	shaders: [key, expand, apply],
	amount,
	quality,
}: {
	graph: LayerGraph;
	input: number;
	width: number;
	height: number;
	shaders: readonly Buffer[];
	amount: number;
	quality: number;
}) {
	if (!Number.isFinite(quality) || !Number.isFinite(amount))
		throw new RangeError("Invalid matte choker");
	const ratio = Math.max(0.25, Math.min(1, quality));
	const size = {
		width: Math.max(1, Math.floor(width * ratio)),
		height: Math.max(1, Math.floor(height * ratio)),
	};
	const keyed = graph.stage({
		...size,
		source: fragment({ bytes: key }),
		inputs: { u_inputTexture: input },
		uniforms: {
			u_enableColorKey: 1,
			u_keyColor: [0, 1, 0],
			u_colorTolerance: 0,
		},
	});
	const matte = graph.stage({
		...size,
		source: fragment({ bytes: expand }),
		inputs: { u_inputTexture: keyed },
		uniforms: {
			u_ScreenParams: screenParams(size),
			u_chokeAmount: Math.max(-100, Math.min(100, amount)) * 0.5 * ratio,
		},
	});
	return graph.stage({
		source: fragment({ bytes: apply }),
		inputs: { u_inputTexture: input, u_matteTex: matte },
		uniforms: { u_view: 0 },
	});
}
