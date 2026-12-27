import type { LayerGraph } from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

interface EdgePass {
	graph: LayerGraph;
	width: number;
	height: number;
	input: number;
	shaders: readonly Buffer[];
	blurSize: number;
	offset: number;
	smooth: number;
	contrast: number;
	subImpact: number;
	subScale: number;
	cycle?: number;
	noiseScale?: number;
}

export function roughEdge({
	graph,
	width,
	height,
	input,
	shaders: [x, y, edge],
	blurSize,
	offset,
	smooth,
	contrast,
	subImpact,
	subScale,
	cycle = 100,
	noiseScale = 0.5,
}: EdgePass) {
	const size = {
		width: Math.max(1, Math.floor(width / 10)),
		height: Math.max(1, Math.floor(height / 10)),
	};
	let blur = input;
	for (const bytes of [x, y]) {
		blur = graph.stage({
			...size,
			source: fragment({ bytes }),
			inputs: { inputImageTexture: blur },
			uniforms: { u_ScreenParams: screenParams(size), blurSize },
		});
	}
	return graph.stage({
		source: fragment({ bytes: edge }),
		inputs: { inputImageTexture: input, blurImageTexture: blur },
		uniforms: {
			u_ScreenParams: screenParams({ width, height }),
			u_Cycle: cycle,
			u_Offset: [0, 0],
			u_Scale: [noiseScale, noiseScale],
			u_Rotate: 0,
			u_Complexity: 3,
			u_Evolution: 0,
			u_SubImpact: subImpact,
			u_SubScale: subScale,
			u_SubRotate: 0,
			u_SubOffset: [0, 0],
			u_Brightness: 0,
			u_Contrast: contrast,
			blurSize,
			edgeOffset: offset,
			edgeSmooth: smooth,
		},
	});
}
