import type { FlightPlan } from "./layer-flight.js";
import type { FrameTime } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { layerAnimation } from "./layer-animation.js";
import { layerSpeed } from "./layer-session.js";
import { kineticGlow } from "./layer-kinetic.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { reboundCamera } from "./layer-rebound-camera.js";

export function reboundClock({ speed }: { speed?: number }) {
	const rate = layerSpeed({ speed });
	return ({ seconds, duration }: FrameTime) => {
		const us = Math.round(seconds * 1e6);
		const remaining =
			((Math.max(3e6, Math.round(duration * 1e6)) - us) / 1e6) * rate;
		return {
			time: ((us / 1e6) * rate) % 2.76667,
			release: remaining >= 0 && remaining <= 0.3 ? remaining * 3.3333 : 1,
		};
	};
}

export function rebound(plan: FlightPlan) {
	const {
		graph,
		width,
		height,
		animation,
		stages,
		values: [blur, luminance = 1, speed, color = 1],
	} = plan;
	const read = layerAnimation({ animation }),
		at = reboundClock({ speed });
	const track = ({ key, fade = true }: { key: string; fade?: boolean }) => {
		const channel = read({ name: key + "#number" });
		return (f: FrameTime) => {
			const t = at(f);
			return channel(t) * (fade ? t.release : 1);
		};
	};
	const screen = [width, height, 1 + 1 / width, 1 + 1 / height];
	const camera = reboundCamera({
		graph,
		read,
		at,
		width,
		height,
		bytes: stages[0],
	});
	const base = camera({ layer: 0 });
	const brightness = track({
		key: "lumi_find_edge_134-effect0#brightness",
		fade: false,
	});
	const edge = graph.stage({
		source: fragment({ bytes: stages[1], replace: { brightness: "qClock.x" } }),
		inputs: { inputImageTexture: 0 },
		uniforms: {
			u_ScreenParams: screen,
			grayColor: 0,
			lowerLimit: 0,
			upperLimit: 1,
		},
		clock: (f) => [brightness(f)],
	});
	const contour = graph.stage({
		source: fragment({ bytes: stages[2] }),
		inputs: { u_InputTexture: edge },
		uniforms: {
			u_BlackField: 212 / 255,
			u_BlackSoft: 0,
			u_WhiteField: 1,
			u_WhiteSoft: 0,
			u_Reverse: 0,
		},
	});
	const tint = graph.stage({
		source: fragment({ bytes: stages[3], replace: { u_Alpha: "qClock.x" } }),
		inputs: { u_InputTexture: contour, u_colorTexture: -1 },
		uniforms: { u_colorIntensity: color, u_Reverse: 0 },
		clock: (f) => [luminance * at(f).release],
	});
	const glow = kineticGlow({
		graph,
		width,
		height,
		layer: tint,
		stages: stages.slice(4, 8),
		whiteRamp: true,
		sourceAlpha: true,
		threshold: () => 0.53,
		radius: 74,
		intensity: () => 4,
	});
	function gaussian({
		layer,
		amount,
	}: {
		layer: number;
		amount: (f: FrameTime) => number;
	}) {
		let last = layer;
		for (const [axis, bytes] of stages.slice(8, 10).entries()) {
			last = graph.stage({
				source: fragment({ bytes, replace: { u_Sample: "qClock.x" } }),
				inputs: { u_InputTex: last },
				uniforms: {
					u_Angle: 90 * axis,
					u_Steps: 1,
					u_ExpandFlag: 0,
					u_ScreenParams: screen,
				},
				clock: (f) => [Math.floor(Math.max(0, amount(f)))],
			});
		}
		return last;
	}
	function blend({
		lower,
		layer,
		mode,
	}: {
		lower: number;
		layer: number;
		mode: number;
	}) {
		return graph.stage({
			source: fragment({ bytes: stages[10] }),
			inputs: { u_BaseTexure: lower, u_SourceTexture: layer },
			uniforms: { u_BlendMode: mode, u_NeedBlend: 1 },
		});
	}
	const colored = camera({
		layer: gaussian({ layer: glow, amount: () => 12 }),
		edge: true,
	});
	const scene = blend({ lower: base, layer: colored, mode: 12 });
	const w = Math.min(240, width);
	const light = splitChannelGlow({
		plan,
		layer: scene,
		materials: stages.slice(11, 17),
		brightness: track({ key: "S_Glow_135-effect0#brightness" }),
		threshold: track({ key: "S_Glow_135-effect0#threshold", fade: false }),
		size: { width: w, height: Math.max(1, Math.floor((w * height) / width)) },
		spread: 0.06,
		mirror: true,
		channels: [1, 1, 1, 1],
	});
	const contrast = track({ key: "lumi_contrast_135-effect1#intensity" });
	const contrasted = graph.stage({
		source: fragment({ bytes: stages[17] }).replace(
			"void main",
			"\n#define saturation qClock.x\nvoid main"
		),
		inputs: { inputImageTexture: light },
		uniforms: {
			center: 0.501,
			sParamR: 0.24,
			sParamG: 0.14,
			sParamB: 0.17,
			rParamR: 0,
			rParamG: 0,
			rParamB: 0,
		},
		clock: (f) => [1 + 0.48 * contrast(f)],
	});
	const soft = track({ key: "Gaussian_Blur_Root_136-effect0#intensity" }),
		direction = track({ key: "LumiDirectionBlur_136-effect1#intensity" });
	// The slider iterates through the two bindings in order and applies the range again to the Gaussian track.
	const blurred = gaussian({
		layer: contrasted,
		amount: (f) => soft(f) * (blur === undefined ? 1 : 4 * blur),
	});
	const smeared = graph.stage({
		source: fragment({ bytes: stages[18], replace: { u_Sample: "qClock.x" } }),
		inputs: { u_InputTexture: blurred },
		uniforms: {
			u_Angle: 90,
			u_Steps: 3,
			u_ExpandFlag: 0,
			u_mirrorEdge: 0,
			u_ScreenParams: screen,
		},
		clock: (f) => [
			Math.floor(direction(f) * (blur === undefined ? 1 : 2 * blur)),
		],
	});
	const exposure = track({ key: "Exposure_Root_137-effect0#exposure" }),
		gamma = track({
			key: "Exposure_Root_137-effect0#grayscale_correct",
			fade: false,
		});
	const lit = graph.stage({
		source: fragment({
			bytes: stages[19],
			replace: { u_Intensity: "qClock.x", u_GrayscaleCorrect: "qClock.y" },
		}),
		inputs: { u_InputTex: smeared },
		uniforms: { u_Offset: 0, use_linear_light: 0 },
		clock: (f) => [exposure(f), gamma(f)],
	});
	blend({ lower: scene, layer: lit, mode: 0 });
	return {};
}
