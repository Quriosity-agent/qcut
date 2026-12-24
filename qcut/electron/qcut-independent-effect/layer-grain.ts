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
	brightness = 0,
	contrast = 1,
	seed = (frame: FrameTime) => grainTime(frame) / 10,
	reduction,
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
	brightness?: number;
	contrast?: number;
	seed?: (frame: FrameTime) => number;
	combine: 0 | 3 | 4;
	reduction?: { quality: number; bytes: Buffer };
}) {
	if (reduction && !(reduction.quality >= 0 && reduction.quality <= 1))
		throw new RangeError("Invalid grain quality.");
	const downsample =
		reduction !== undefined && width > 360 && reduction.quality < 1;
	const ratio = downsample
		? 360 / width + (1 - 360 / width) * reduction.quality
		: 1;
	const w = Math.max(1, Math.floor(width * ratio));
	const h = Math.max(1, Math.floor(height * ratio));
	const blend = {
		u_combine: combine,
		u_intensity: intensity,
		u_intensityR: channelGain,
		u_intensityG: channelGain,
		u_intensityB: channelGain,
	};
	const noise = graph.stage({
		...(downsample ? { width: w, height: h } : {}),
		source: fragment({ bytes, replace: { u_seed: "qClock.x" } }),
		inputs: { u_InputTexture: layer },
		uniforms: {
			factor1: [1414 / 1000, 0.18, 0.42],
			u_ScreenParams: [w, h, 1 + 1 / w, 1 + 1 / h],
			u_scale: scale,
			u_scaleR: 1,
			u_scaleG: 1,
			u_scaleB: 1,
			u_monochrome: 0,
			u_Brightness: brightness,
			u_Contrast: contrast,
			u_Saturation: 0.5,
			u_onlyNoise: Number(downsample),
			...(downsample ? {} : blend),
		},
		clock: (frame) => [seed(frame)],
	});
	if (!downsample) return noise;
	return graph.stage({
		source: fragment({ bytes: reduction.bytes }),
		inputs: { u_inputTexture: layer, u_noiseTexture: noise },
		uniforms: blend,
	});
}
