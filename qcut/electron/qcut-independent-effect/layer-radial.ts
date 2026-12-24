import type { LayerGraph, FrameTime } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";
export function radialPass({
	graph,
	layer,
	width,
	height,
	amount,
	bytes,
	quality,
	mode = 0,
	weight = 1,
	blurAlpha = true,
	border = 0,
	center = [0.5, 0.5],
}: {
	graph: LayerGraph;
	layer: number;
	width: number;
	height: number;
	amount: (f: FrameTime) => number;
	bytes: Buffer;
	quality: number;
	mode?: number;
	weight?: number;
	blurAlpha?: boolean;
	border?: 0 | 1;
	center?: number[];
}) {
	return graph.stage({
		source: fragment({ bytes, replace: { u_intensity: "qClock.x" } }),
		inputs: { u_inputTexture: layer },
		uniforms: {
			u_ScreenParams: screenParams({ width, height }),
			u_inverseGammaCorrection: 0,
			u_gamma: 2.2,
			u_center: center,
			u_quality: quality * 100,
			u_blurType: mode,
			u_normalizationSample: 50,
			u_sampleScale: 8,
			u_sampleBias: 5,
			u_dither: 0.5,
			u_weightDecay: weight,
			u_borderType: border,
			u_blurAlpha: Number(blurAlpha),
		},
		clock: (f) => [amount(f) / 200],
	});
}
