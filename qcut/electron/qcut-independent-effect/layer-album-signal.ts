import { type FrameTime } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { layerAnimation } from "./layer-animation.js";
import type { AlbumPlan } from "./layer-album.js";

type Control = (frame: FrameTime) => number;
interface SignalParams {
	source: number;
	quality: Control;
	strength: number;
	sharpen: number;
	size: number;
	noise?: number;
	seed?: Control;
	hue?: Control;
	moire?: Control;
	spread?: number;
}
export function signalPass({
	graph,
	width,
	height,
	stages,
	source,
	quality,
	strength,
	sharpen,
	size,
	noise = 0,
	seed = () => 0,
	hue = () => noise,
	moire = () => noise,
	spread = 0,
}: Pick<AlbumPlan, "graph" | "width" | "height" | "stages"> & SignalParams) {
	const w = Math.max(Math.floor(width / 2), 1),
		h = Math.max(Math.floor(height / 2), 1);
	const u_ScreenParams = [w, h, 1 + 1 / w, 1 + 1 / h];
	const half = { width: w, height: h };
	const head = graph.stage({
		...half,
		source: fragment({ bytes: stages[0], replace: { lowQuality: "qClock.x" } }),
		inputs: { inputImageTexture: source, lutImageTexture: -1 },
		uniforms: { u_ScreenParams, filterIntensity: strength },
		clock: (f) => [quality(f)],
	});
	const line = graph.stage({
		...half,
		source: fragment({ bytes: stages[1] }),
		inputs: { inputImageTexture: head },
		uniforms: { u_ScreenParams, signalStrength: 1 },
	});
	const edge = graph.stage({
		...half,
		source: fragment({ bytes: stages[2] }),
		inputs: { inputImageTexture: head, blurImageTexture: line },
		uniforms: {
			u_ScreenParams,
			signalStrength: 1,
			sharpenSize: size,
			sharpenIntensity: sharpen,
			destruction: 0,
		},
	});
	const grain = graph.stage({
		...half,
		source: fragment({
			bytes: stages[3],
			replace: {
				randomSeed: "qClock.x",
				time: "qClock.y",
				hueNoise: "qClock.z",
				moireNoise: "qClock.w",
			},
		}),
		inputs: { inputImageTexture: edge },
		uniforms: {
			u_ScreenParams,
			chromaNoise: noise,
			chromaloss: spread ? noise : 0,
			destruction: 0,
			moireSize: 0.5,
			moireSpeed: 0,
		},
		clock: (f) => [seed(f), f.time, hue(f), moire(f)],
	});
	let blur = grain;
	for (const bytes of [stages[4], stages[5]])
		blur = graph.stage({
			...half,
			source: fragment({ bytes }),
			inputs: { inputImageTexture: blur },
			uniforms: { u_ScreenParams, blurSize: 3 },
		});
	const result = graph.stage({
		...half,
		source: fragment({ bytes: stages[6] }),
		inputs: { inputImageTexture: grain, blurImageTexture: blur },
		uniforms: { u_ScreenParams, d2dIntensity: spread },
	});
	return graph.stage({
		source: fragment({ bytes: stages[7] }),
		inputs: { inputImageTexture: result },
		uniforms: {},
	});
}
export function earlyReel(plan: AlbumPlan) {
	const {
		width,
		height,
		stages,
		graph,
		values: [intensity = 0.5, strength = 0.5],
		animation,
	} = plan;
	const seed = layerAnimation({ animation })({
		name: "LumiGlitchSignal_30-effect2#randomSeed#number",
	});
	const grain = graph.stage({
		source: fragment({ bytes: stages[8], replace: { u_seed: "qClock.x" } }),
		inputs: { u_InputTexture: 0 },
		uniforms: {
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			factor1: [1, 1, 1],
			u_scale: 0.2,
			u_scaleR: 1,
			u_scaleG: 1,
			u_scaleB: 1,
			u_intensity: 0.01,
			u_intensityR: 0.5,
			u_intensityG: 0.5,
			u_intensityB: 0.5,
			u_combine: 3,
			u_Saturation: 0.5,
			u_monochrome: 0,
			u_onlyNoise: 0,
			u_Brightness: 0,
			u_Contrast: 1,
		},
		clock: (f) => [f.time / 10],
	});
	const light = graph.stage({
		source: fragment({ bytes: stages[9] }),
		inputs: {
			inputImageTexture: grain,
			inputImageTexture2: -2,
			inputImageTexture3: -3,
		},
		uniforms: { intensity },
	});
	const filtered = signalPass({
		...plan,
		source: light,
		quality: () => 1,
		strength,
		sharpen: 0.01,
		size: 1,
		noise: 0.005,
		seed,
		spread: 0.2,
	});
	// Bradford adaptation for the fixed 6500 K, -50 tint white point.
	graph.stage({
		source: fragment({ bytes: stages[10] }),
		inputs: { u_inputTexture: filtered },
		uniforms: {
			u_redVec3: [0.979241344, -0.0461699405, 0.000143210717],
			u_greenVec3: [0.00231911771, 1.02185349, 0.00159062102],
			u_blueVec3: [-0.000782676305, -0.00523501594, 0.952242436],
		},
	});
}
