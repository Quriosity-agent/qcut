import { layerGraph, type FrameTime } from "./layer-composition.js";
import { layerAnimation } from "./layer-animation.js";
import { spinSource } from "./layer-kinetic-spin.js";
import { cameraPlane } from "./layer-camera-plane.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { materialStages, fragment } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";
import { compositeLastLayer } from "./source-composite.js";
import { LAYER_WHIRL_PRESETS } from "./layer-whirl-presets.js";
export type WhirlKind = (typeof LAYER_WHIRL_PRESETS)[number]["kind"];
export function isWhirl(kind: string): kind is WhirlKind {
	return LAYER_WHIRL_PRESETS.some((p) => p.kind === kind);
}
const exposureEnd = 1.03333;
export function whirlFrame({ time }: { time: number }) {
	return Math.floor(Math.fround(time) * 30) % 5;
}
export function openWhirl(session: LayerSession & { kind: WhirlKind }) {
	const { width, height, data, values } = session;
	const [speed, rotate, intensity = 0.5, blur = 0.5, light = 0.5] = values;
	const graph = layerGraph(session);
	const [motion, plane, radial, exposure, plate, blend, streak] =
		materialStages(session);
	const screen = screenParams(session);
	const track = layerAnimation({ animation: data.animation });
	const angle = rotate === undefined ? 1 : rotate * 2;
	const power = intensity * 2;
	// The rotation slider affects the live pose only. The previous shutter pose stays unscaled.
	const pose = ["", "ae_pre_"].map((prefix) => {
		const base = "lumi_motion_blur_2d_196-effect0#" + prefix;
		const x = track({ name: base + "position#vector" }),
			y = track({ name: base + "position#vector", axis: 1 });
		const zoom = track({ name: base + "scale_x#number" }),
			spin = track({ name: base + "rotate#number" });
		return (f: FrameTime) => [
			x(f) - 0.5,
			y(f) - 0.5,
			zoom(f),
			spin(f) * (prefix ? 1 : angle),
		];
	});
	const span = track({
		name: "lumi_motion_blur_2d_196-effect0#vIntensity#number",
	});
	const sweep = graph.stage({
		source: spinSource({ bytes: motion, identityInput: "inputImageTexture" }),
		inputs: { inputImageTexture: 0 },
		uniforms: {
			u_ScreenParams: screen,
			minSamples: 64,
			maxSamples: 24,
			mirrorEdge: 1,
		},
		clock: (f) => {
			const [current, previous] = pose.map((p) => p(f));
			const shutter = span(f) * power;
			return [
				...current.map((v, j) => v + (v - previous[j]) * shutter),
				...current,
			];
		},
	});
	const tx = track({ name: "AE_Transform_196-effect1#position_x#number" }),
		ty = track({ name: "AE_Transform_196-effect1#position_y#number" });
	const scale = track({ name: "AE_Transform_196-effect1#scale_x#number" });
	const pitch = track({ name: "AE_Transform_196-effect1#xRotation#number" });
	const yaw = track({ name: "AE_Transform_196-effect1#yRotation#number" });
	const roll = track({ name: "AE_Transform_196-effect1#rotation#number" });
	const camera = cameraPlane({
		graph,
		width,
		height,
		layer: sweep,
		bytes: plane,
		view: (f) => ({
			dx: (tx(f) / 540 - 1) * power,
			dy: (1 - ty(f) / 960) * power,
			scale: 1 + (scale(f) / 100 - 1) * power,
			pitch: pitch(f) * (rotate ?? 1),
			yaw: yaw(f) * (rotate ?? 1),
			roll: roll(f) * angle,
		}),
	});
	const radius = track({ name: "Radial_Blur_Root_196-effect2#Amount#number" });
	const rotated = graph.stage({
		source: fragment({ bytes: radial, replace: { u_Amount: "qClock.x" } }),
		inputs: { u_InputTex: camera },
		uniforms: {
			u_Quality: 10,
			u_Alpha: 1,
			u_ScreenParams: screen,
			u_Center: [0.5, 0.5],
		},
		clock: (f) => [radius(f) * blur * 2],
	});
	const brightness = track({
		name: "Exposure_Root_197-effect1#exposure#number",
	});
	const lit = graph.stage({
		source: fragment({ bytes: exposure, replace: { u_Intensity: "qClock.x" } }),
		inputs: { u_InputTex: rotated },
		uniforms: {
			u_Alpha: 1,
			u_Offset: 0,
			u_GrayscaleCorrect: 1,
			use_linear_light: 0,
		},
		clock: (f) => [brightness(f) * light * 2],
	});
	const combine = ({ base, top }: { base: number; top: number }) =>
		graph.stage({
			source: fragment({ bytes: blend }),
			inputs: { u_SourceTexture: top, u_BaseTexure: base },
			uniforms: { u_NeedBlend: 1, u_BlendMode: 0 },
		});
	const developed = combine({ base: rotated, top: lit });
	const opacity = track({
		name: "LumiAnimSeqLoadAndCrop_229-effect0#opacity#number",
	});
	const texture = track({
		name: "LumiAnimSeqLoadAndCrop_229-effect0#seqTime#number",
	});
	const highlights = graph.stage({
		source: fragment({
			bytes: plate,
			replace: { u_opacity: "qClock.x" },
		}).replace("#define uv0 vUv", "#define uv0 vec2(vUv.x,1.-vUv.y)"),
		inputs: { u_inputTexture: -1, u_seqTexture: -1 },
		uniforms: {
			u_convertAlpha: 0,
			u_scale: [1, 1],
			u_seqTexSize: [394, 700],
			u_ScreenParams: screen,
			u_cropType: 0,
			u_edgeType: 0,
		},
		clock: (f) => [f.time < exposureEnd ? opacity(f) : 0],
	});
	const flashed = graph.stage({
		source: fragment({ bytes: blend }).replace(
			"uniform int u_NeedBlend;",
			"#define u_NeedBlend int(qClock.x)"
		),
		clock: (f) => [Number(f.time < exposureEnd)],
		inputs: { u_SourceTexture: highlights, u_BaseTexure: developed },
		uniforms: { u_BlendMode: 12 },
	});
	const amount = track({
		name: "LumiDirectionBlur_199-effect0#intensity#number",
	});
	const blurred = graph.stage({
		source: fragment({ bytes: streak, replace: { u_Sample: "qClock.x" } }),
		inputs: { u_InputTexture: flashed },
		uniforms: {
			u_ScreenParams: screen,
			u_Angle: 90,
			u_Steps: 1,
			u_ExpandFlag: 0,
			u_mirrorEdge: 0,
		},
		clock: (f) => [Math.floor(amount(f) * blur * 2)],
	});
	combine({ base: flashed, top: blurred });
	compositeLastLayer({ graph });
	return openLayerSession({
		...session,
		graph,
		timing: { speed },
		images: (f) => [whirlFrame({ time: texture(f) })],
	});
}
