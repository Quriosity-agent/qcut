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
	evolution,
	fix = 0,
	tile = 2,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	layer: number;
	stages: readonly Buffer[];
	strength: (f: FrameTime) => number;
	evolution?: (f: FrameTime) => number;
	fix?: number;
	tile?: number;
	scale: (f: FrameTime) => number;
}) {
	const small = {
		width: Math.max(1, Math.floor(width / 4)),
		height: Math.max(1, Math.floor(height / 4)),
	};
	const { u_Scale: _, ...uniforms } = turbulenceUniforms({ scale: 1, tile });
	const render = () =>
		graph.stage({
			...small,
			source: roundLattice({
				source: fragment({
					bytes: stages[0],
					replace: {
						u_Scale: "qClock.xx",
						...(evolution ? { u_Evolution: "qClock.y" } : {}),
					},
				}),
			}),
			inputs: {},
			uniforms: {
				...uniforms,
				u_Cycle: 300,
				...(evolution ? {} : { u_Evolution: 0 }),
				u_ScreenParams: screenParams(small),
			},
			clock: (f) => (evolution ? [scale(f), evolution(f)] : [scale(f)]),
		});
	const field = evolution
		? graph.during({ visible: (f) => strength(f) !== 0, render })
		: render();
	return graph.stage({
		source: fragment({
			bytes: stages[1],
			replace: { u_Scale: "qClock.xx", u_Contrast: "qClock.y" },
		}),
		inputs: { noiseTexture: field, inputImageTexture: layer },
		uniforms: {
			...uniforms,
			u_fix_type: fix,
			u_ScreenParams: screenParams({ width, height }),
		},
		clock: (f) => [scale(f), strength(f)],
	});
}
