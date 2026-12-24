import { readCurveSet } from "./animation-curves.js";
import type { LayerSession } from "./layer-session.js";
import { layerShader } from "./layer-composition.js";
import {
	fragment,
	materialStages,
	openGraphSession,
	type Stage,
} from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import { SEEK_LIVE_INTRO_PRESETS } from "./seek-live-intro-presets.js";
export type LiveIntroKind = (typeof SEEK_LIVE_INTRO_PRESETS)[number]["kind"];
export function isLiveIntro(kind: string): kind is LiveIntroKind {
	return SEEK_LIVE_INTRO_PRESETS.some((p) => p.kind === kind);
}
export function introClock({
	animation,
	values,
}: {
	animation?: Buffer | null;
	values: LayerSession["values"];
}) {
	if (!animation) throw new Error("Missing live intro curves.");
	const [speed = 0.5, color = 1, light = 0.5, blur = 0.6] = values;
	const [
		zoom,
		lighting,
		radius,
		scale,
		fade,
		stillExposure,
		stillOpacity,
		separator,
	] = readCurveSet({
		text: animation.toString("utf8"),
		name: "AE",
		tracks: [
			"0_RadialBlur",
			"0_Exposure",
			"0_GaussianBlur",
			"0_Scale",
			"0_Opacity",
			"1_Exposure",
			"1_Opacity",
			"Blur_separator",
		],
	});
	const lead = 1 - (speed * 25) / 30;
	return ({
		seconds,
		historyChange,
	}: {
		seconds: number;
		historyChange?: number;
	}) => {
		const time = Math.round(seconds * 1e6) / 1e6;
		const t = {
			seconds: time < lead ? ((time / lead) * 17) / 30 : time - lead + 17 / 30,
		};
		const gate = t.seconds >= 31 / 30 && t.seconds < 38 / 30;
		return [
			t.seconds <= 65 / 30 ? 1 : 0,
			lighting(t)[0] * light * 2,
			historyChange === 0 ? 1 : 0,
			1,
			(radius(t)[0] * blur) / 0.6,
			100 / scale(t)[0],
			fade(t)[0] / 100,
			stillOpacity(t)[0] / 100,
			1 - color,
			stillExposure(t)[0] * light * 2,
			gate ? (15 * blur) / 0.6 : 0,
			0.43 - separator(t)[1] / 1920,
			(zoom(t)[0] * blur) / 120,
		];
	};
}
function expose({
	layer,
	bytes,
	value,
}: {
	layer: number;
	bytes: Buffer;
	value: string;
}): Stage {
	return {
		source: fragment({
			bytes,
			replace: {
				u_redExposure: value,
				u_greenExposure: value,
				u_blueExposure: value,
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
	};
}
function gaussian({
	first,
	axis,
	bytes,
	ratio,
	value,
}: {
	first: number;
	axis: "X" | "Y";
	bytes: Buffer;
	ratio: number;
	value: string;
}): Stage {
	return {
		source: fragment({
			bytes,
			replace: {
				["u_sample" + axis]: value,
				["u_sigma" + axis]: value + "*" + (ratio * 0.0004).toPrecision(10),
			},
		}),
		inputs: { u_inputTexture: first },
		uniforms: {
			["u_step" + axis]: ratio * 0.001,
			u_gamma: 2.2,
			u_inverseGammaCorrection: 1,
			u_borderType: 0,
			u_blurAlpha: 1,
		},
	};
}
export function openLiveIntro(session: LayerSession & { kind: LiveIntroKind }) {
	const { data, width, height, frameRate, values } = session;
	const [radial, exposure, x, y, saturate, separator] = materialStages({
		data,
	});
	const pair = ({ layer, value }: { layer: number; value: string }) => [
		gaussian({
			first: layer,
			axis: "X",
			bytes: x,
			ratio: Math.min(1, height / width),
			value,
		}),
		gaussian({
			first: layer + 1,
			axis: "Y",
			bytes: y,
			ratio: Math.min(1, width / height),
			value,
		}),
	];
	const passes: Stage[] = [
		{
			source: fragment({
				bytes: radial,
				replace: { u_intensity: "qControl.x" },
			}),
			inputs: { u_inputTexture: 0 },
			uniforms: {
				u_inverseGammaCorrection: 0,
				u_gamma: 2.2,
				u_dither: 0,
				u_center: [0.5, 0.5],
				u_quality: 50,
				u_sampleScale: 15,
				u_sampleBias: 20,
				u_weightDecay: 1,
				u_normalizationSample: 50,
				u_borderType: 0,
				u_blurType: 1,
				u_blurAlpha: 1,
			},
		},
		expose({ layer: 1, bytes: exposure, value: "qClock.y" }),
		...pair({ layer: 2, value: "qExtra.x" }),
		{
			source: layerShader({
				body: "uniform sampler2D moving;void main(){pixel=texture(moving,(vUv-.5)*qExtra.y+.5)*qExtra.z;}",
			}),
			inputs: { moving: 4 },
			uniforms: {},
		},
		{
			source: fragment({
				bytes: saturate,
				replace: { u_intensity: "qDetail.x" },
			}),
			inputs: {},
			history: { u_inputTexture: { cache: 0, age: 1 } },
			uniforms: {},
		},
		expose({ layer: 6, bytes: exposure, value: "qDetail.y" }),
		{
			source: layerShader({
				body: "uniform sampler2D frozen,liveLayer;void main(){vec4 top=texture(frozen,vUv)*qExtra.w;pixel=top+texture(liveLayer,vUv)*(1.-top.a);}",
			}),
			inputs: { frozen: 7, liveLayer: 5 },
			uniforms: {},
		},
		...pair({ layer: 8, value: "qDetail.z" }),
		{
			source: fragment({
				bytes: separator,
				replace: { u_separator: "qDetail.w" },
			}),
			inputs: { u_texBase: 8, u_texBlur: 10 },
			uniforms: {},
		},
	];
	for (const pass of passes) pass.enabledSlot = 0;
	passes.push(sourceOverStage({ layer: 11, originalAfterWindow: true }));
	return openGraphSession({
		...session,
		passes,
		history: {
			frameRate,
			holdUntilRewind: true,
			captures: [{ source: 0, depth: 1, stride: 1, indexed: true }],
		},
		clockVectors: 4,
		clock: introClock({ animation: data.animation, values }),
	});
}
