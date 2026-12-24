import { topDownQuad } from "./source-composite.js";
import { topDownSampler } from "./layer-sampling.js";
import { referenceSize } from "./layer-blur.js";
import type { LayerGraph, FrameTime } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
export function strongSharpen({
	graph,
	layer,
	width,
	height,
	amount,
	range = 1.5,
	materials,
}: {
	graph: LayerGraph;
	layer: number;
	width: number;
	height: number;
	range?: number;
	amount: (f: FrameTime) => number;
	materials: readonly Buffer[];
}) {
	// Both supported radii use two taps per axis.
	const radius = (range * referenceSize({ width, height })) / 1000,
		dx = radius / width,
		dy = radius / height;
	const x = graph.stage({
		vertex: topDownQuad,
		source: fragment({ bytes: materials[0] }),
		inputs: { u_inputTexture: layer },
		uniforms: { u_sampleX: 2, u_sigmaX: 0.8 * dx, u_dx: dx, u_borderType: 0 },
	});
	return graph.stage({
		source: topDownSampler({
			sampler: "u_blurMidTexture",
			source: fragment({
				bytes: materials[1],
				replace: { u_strength: "qClock.x" },
			}),
		}),
		inputs: { u_inputTexture: layer, u_blurMidTexture: x },
		uniforms: { u_sampleY: 2, u_sigmaY: 0.8 * dy, u_dy: dy, u_borderType: 0 },
		clock: (f) => [10 * amount(f)],
	});
}
