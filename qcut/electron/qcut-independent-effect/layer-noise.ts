import { layerAnimation } from "./layer-animation.js";
import { layerGraph } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import { LAYER_NOISE_PRESETS } from "./layer-noise-presets.js";
export type NoiseKind = (typeof LAYER_NOISE_PRESETS)[number]["kind"];
export function isNoise(kind: string): kind is NoiseKind {
	return LAYER_NOISE_PRESETS.some((p) => p.kind === kind);
}
export function glitchWindow({ time }: { time: number }) {
	return time % 0.75 < 0.3125;
}
export function glitchGraph({
	width,
	height,
	animation,
	materials: [chroma, noise, sample, displace],
}: {
	width: number;
	height: number;
	animation: LayerSession["data"]["animation"];
	materials: readonly Buffer[];
}) {
	const graph = layerGraph({ width, height });
	const track = layerAnimation({ animation });
	const colorChannel = "LumiChromaticAberration_45-effect0#";
	const noiseChannel = "LumiTurbulentNoise_33-effect0#";
	const x = track({ name: colorChannel + "offsetX#number" });
	const y = track({ name: colorChannel + "offsetY#number" });
	const offset = track({ name: noiseChannel + "offset_y#number" });
	const scale = track({ name: noiseChannel + "scale_y#number" });
	const split = graph.stage({
		source: fragment({
			bytes: chroma,
			replace: { u_offsetX: "qClock.x", u_offsetY: "qClock.y" },
		}),
		inputs: { u_inputTexture: 0 },
		uniforms: {},
		clock: (f) => [x(f) * 0.2, y(f) * 0.2],
	});

	const w = Math.max(1, Math.floor(width * 0.5)),
		h = Math.max(1, Math.floor(height * 0.5));
	const map = graph.stage({
		width: w,
		height: h,
		source: fragment({
			bytes: noise,
			replace: { u_offset: "qClock.xy", u_scale: "qClock.zw" },
		}),
		inputs: {},
		uniforms: {
			u_cycle: 300,
			u_ScreenParams: [w, h, 1 + 1 / w, 1 + 1 / h],
			u_interpolationUVMap: 1000,
			// The runtime overwrites the fractal selector with the unset material type.
			u_type: 0,
			u_rotate: 0,
			u_complexity: 5.29,
			u_evolution: 205 / 90,
			u_subImpact: 0.42,
			u_subScale: 0.641,
			u_subRotate: -11,
			u_subOffset: [0.18, 0],
			u_brightness: -0.01,
			u_contrast: 0,
		},
		clock: (f) => [2.9, offset(f), 0.681, 10 * scale(f)],
	});
	const field = graph.stage({
		source: fragment({ bytes: sample }),
		inputs: { inputImageTexture: map },
		uniforms: {},
	});
	// The displacement map also shows through transparent areas beneath both source layers.
	const bg = graph.blend({ background: field, foreground: 0 });
	const shape = graph.blend({ background: bg, foreground: split });
	const warped = graph.stage({
		source: fragment({
			bytes: displace,
			replace: { u_horizontalIntensity: "qClock.x" },
		}),
		inputs: {
			u_InputTexture: shape,
			u_horizontalImage: field,
			u_verticalImage: field,
		},
		uniforms: {
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			u_horizontalFlag: 1,
			u_verticalFlag: 1,
			u_horizontalType: 0,
			u_verticalType: 3,
			u_verticalIntensity: 0,
			u_edgeType: 0,
		},
		clock: (f) => [glitchWindow(f) ? 0.47 : 0],
	});
	graph.stage(sourceOverStage({ layer: warped }));
	return graph;
}
export function openNoise(session: LayerSession) {
	const { width, height, data, values } = session;
	const graph = glitchGraph({
		width,
		height,
		animation: data.animation,
		materials: materialStages(session),
	});
	return openLayerSession({
		...session,
		graph,
		timing: { speed: values[0], duration: 2.9375 },
	});
}
