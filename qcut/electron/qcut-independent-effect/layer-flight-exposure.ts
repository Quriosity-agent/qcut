import type { FrameTime, LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

export function flightExposure({
	graph,
	bytes,
	layer,
	exposure,
}: {
	graph: LayerGraph;
	bytes: Buffer;
	layer: number;
	exposure: (frame: FrameTime) => number;
}) {
	return graph.stage({
		source: fragment({
			bytes,
			replace: {
				u_redExposure: "qClock.x",
				u_greenExposure: "qClock.x",
				u_blueExposure: "qClock.x",
			},
		}),
		inputs: { u_inputTexture: layer },
		uniforms: {
			u_noUseLinearLight: 0,
			u_gamma: 2.2,
			u_redOffset: 0,
			u_greenOffset: 0,
			u_blueOffset: 0,
			u_redGrayscaleCorrection: 1,
			u_greenGrayscaleCorrection: 1,
			u_blueGrayscaleCorrection: 1,
		},
		clock: (f) => [exposure(f)],
	});
}
