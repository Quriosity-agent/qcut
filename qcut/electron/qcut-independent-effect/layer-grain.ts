import { fragment } from "./seek-graph.js";
import type { LayerGraph, FrameTime } from "./layer-composition.js";

// The noise clock follows presentation time across composition loops.
export function grainTime({ seconds }: Pick<FrameTime, "seconds">) {
	return Math.round(seconds * 1e6) / 1e6;
}
export function filmGrain({
	graph,
	width,
	height,
	bytes,
	layer = 0,
	scale,
	intensity,
	channelGain = 1,
	combine,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	bytes: Buffer;
	layer?: number;
	scale: number;
	intensity: number;
	channelGain?: number;
	combine: 0 | 3 | 4;
}) {
	return graph.stage({
		source: fragment({ bytes, replace: { u_seed: "qClock.x" } }),
		inputs: { u_InputTexture: layer },
		uniforms: {
			factor1: [1414 / 1000, 0.18, 0.42],
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			u_scale: scale,
			u_scaleR: 1,
			u_scaleG: 1,
			u_scaleB: 1,
			u_monochrome: 0,
			u_Brightness: 0,
			u_Contrast: 1,
			u_combine: combine,
			u_Saturation: 0.5,
			u_onlyNoise: 0,
			u_intensity: intensity,
			u_intensityR: channelGain,
			u_intensityG: channelGain,
			u_intensityB: channelGain,
		},
		clock: (frame) => [grainTime(frame) / 10],
	});
}
