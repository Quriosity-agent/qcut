import type { LayerGraph, FrameTime } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";
import { roundLattice, turbulenceUniforms } from "./seek-turbulence.js";

export function warpField({
	graph,
	width,
	height,
	layer,
	stages,
	strength,
	scale,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	layer: number;
	stages: readonly Buffer[];
	strength: (f: FrameTime) => number;
	scale: (f: FrameTime) => number;
}) {
	const small = {
		width: Math.max(1, Math.floor(width / 4)),
		height: Math.max(1, Math.floor(height / 4)),
	};
	const { u_Scale: _, ...uniforms } = turbulenceUniforms({ scale: 1, tile: 2 });
	const field = graph.stage({
		...small,
		source: roundLattice({
			source: fragment({ bytes: stages[0], replace: { u_Scale: "qClock.xx" } }),
		}),
		inputs: {},
		uniforms: {
			...uniforms,
			u_Cycle: 300,
			u_Evolution: 0,
			u_ScreenParams: screenParams(small),
		},
		clock: (f) => [scale(f)],
	});
	return graph.stage({
		source: fragment({
			bytes: stages[1],
			replace: { u_Scale: "qClock.xx", u_Contrast: "qClock.y" },
		}),
		inputs: { noiseTexture: field, inputImageTexture: layer },
		uniforms: { ...uniforms, u_ScreenParams: screenParams({ width, height }) },
		clock: (f) => [scale(f), strength(f)],
	});
}
