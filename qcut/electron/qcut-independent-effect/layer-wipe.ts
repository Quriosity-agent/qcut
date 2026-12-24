import { layerAnimation } from "./layer-animation.js";
import {
	layerGraph,
	layerShader,
	type LayerGraph,
	type FrameTime,
} from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { shadowPass } from "./layer-shadow.js";
import { softGlow } from "./layer-soft-glow.js";
import { gaussianPass } from "./layer-blur.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import { LAYER_WIPE_PRESETS } from "./layer-wipe-presets.js";

export type WipeKind = (typeof LAYER_WIPE_PRESETS)[number]["kind"];
export function isWipe(kind: string): kind is WipeKind {
	return LAYER_WIPE_PRESETS.some((p) => p.kind === kind);
}

interface WipePlan {
	graph: LayerGraph;
	width: number;
	height: number;
	values: LayerSession["values"];
	materials: readonly Buffer[];
	track: ReturnType<typeof layerAnimation>;
}
export function wipe({
	graph,
	materials,
	track,
	layer,
	id,
	rotation,
	feather = 0,
}: WipePlan & {
	layer: number;
	id: string;
	rotation?: number;
	feather?: number | ((frame: FrameTime) => number);
}) {
	const key = "LumiLinearWipe_" + id + "#";
	const progress = track({ name: key + "progress#number" });
	const angle =
		rotation === undefined
			? track({ name: key + "rotation#number" })
			: () => rotation;
	return graph.stage({
		source: fragment({
			bytes: materials[0],
			replace: {
				u_progress: "qClock.x",
				u_rotation: "qClock.y",
				...(typeof feather === "number" ? {} : { u_feather: "qClock.z" }),
			},
		}),
		inputs: { u_inputTexture: layer },
		uniforms: typeof feather === "number" ? { u_feather: feather } : {},
		clock: (frame) => [
			2 * progress(frame) - 0.5,
			angle(frame),
			...(typeof feather === "number" ? [] : [feather(frame)]),
		],
	});
}
function haze(plan: WipePlan) {
	const {
		materials: [, x, y, ...materials],
		graph,
	} = plan;
	const blur = gaussianPass({
		...plan,
		x,
		y,
		layer: 0,
		strength: 15,
		maximum: 15,
		quality: 0.5,
	});
	const cut = wipe({ ...plan, layer: blur, id: "31-effect2", rotation: 90 });
	const light = softGlow({
		...plan,
		layer: cut,
		materials,
		threshold: 1,
		exposure: 0.7,
		quality: 0.4,
		amount: 50,
	});
	return graph.blend({ background: 0, foreground: light });
}
export function rampedSettings({
	values: [, blur, quality, angle, feather, opacity],
}: Pick<WipePlan, "values">) {
	return {
		strength: blur === undefined ? 150 : 300 * blur,
		quality: quality ?? 0.5,
		rotation: angle === undefined ? 0 : 360 * angle - 180,
		feather: feather === undefined ? 0.005 : 0.02 * feather,
		opacity: opacity ?? 1,
	};
}
function ramped(plan: WipePlan) {
	const {
		materials: [, x, y, ...materials],
		graph,
	} = plan;
	const { strength, quality, rotation, feather, opacity } =
		rampedSettings(plan);
	const base = graph.place({ layer: 0, pose: { opacity } });
	const blur = gaussianPass({
		...plan,
		x,
		y,
		layer: 0,
		strength,
		maximum: strength,
		quality,
	});
	const cut = wipe({
		...plan,
		layer: blur,
		id: "40-effect1",
		rotation,
		feather,
	});
	const shade = shadowPass({
		...plan,
		layer: cut,
		mask: -1,
		materials,
		angle: 450,
		distance: 6,
		radius: 20,
		opacity: 0.65,
	});
	return graph.blend({ background: base, foreground: shade });
}
function rotating(plan: WipePlan) {
	const {
		width,
		height,
		materials: [, tritone, pack, blur, shade, aa],
		track,
		graph,
	} = plan;
	const scale = track({
		name: "LumiAnimSeqLoadAndCrop_34-effect0#scale_1_1#number",
	});
	// The input has no dimensions on the opening tick. Both fill layers sample the bottom row.
	const row = ({ seconds }: { seconds: number }) => (seconds === 0 ? 0 : 1);
	const base = graph.stage({
		source: fragment({ bytes: tritone }).replace(
			"#define v_uv vUv",
			"#define v_uv vec2(vUv.x,vUv.y*qClock.x)"
		),
		inputs: { u_InputTexture: 0 },
		clock: (frame) => [row(frame)],
		uniforms: {
			u_highlightColor: [0, 0, 0, 1],
			u_middleColor: [0, 0, 0, 1],
			u_shadowColor: [0, 0, 0, 1],
			u_oriAlpha: 0.24,
		},
	});
	const enlarged = graph.stage({
		source: layerShader({
			body: `
uniform sampler2D image;
void main(){
 vec2 p=fract((vUv-.5)/qClock.x+.5);
 pixel=texture(image,vec2(p.x,p.y*qClock.y));
}`,
		}),
		inputs: { image: 0 },
		uniforms: {},
		clock: (frame) => [scale(frame), row(frame)],
	});
	const upper = wipe({ ...plan, layer: enlarged, id: "34-effect1" });
	let layer = wipe({ ...plan, layer: upper, id: "34-effect2" });
	for (const angle of [0, -180]) {
		layer = shadowPass({
			...plan,
			layer,
			mask: -1,
			materials: [pack, blur, shade],
			color: [1, 1, 1, 1],
			angle,
			distance: 50,
			radius: 32,
			opacity: 0.5,
		});
	}
	const smooth = graph.stage({
		// The package defines seven of ten edge-search steps. The remaining taps
		// stay in place in the reference render, while desktop GLSL leaves them undefined.
		source: fragment({ bytes: aa }).replace(
			"QUALITY[6] = 8.0;",
			"QUALITY[6] = 8.0; QUALITY[7] = 0.0; QUALITY[8] = 0.0; QUALITY[9] = 0.0;"
		),
		inputs: { inputImageTexture: layer },
		uniforms: { FBS: [width, height] },
	});
	return graph.blend({ background: base, foreground: smooth });
}
function slide(plan: WipePlan) {
	const {
		width,
		height,
		graph,
		values: [speed, filter],
		materials: [, sat, prism, gain, ...materials],
	} = plan;
	const saturation = ({ layer, value }: { layer: number; value: number }) =>
		graph.stage({
			source: fragment({ bytes: sat }),
			inputs: { u_inputTexture: layer },
			uniforms: { u_intensity: Math.max(0, 1 + value) },
		});
	const tone = saturation({
		layer: 0,
		value: -0.42 * (filter === undefined ? 1 : 1 + 9 * filter),
	});
	const center = [0.5, 0.5];
	const highlight = graph.stage({
		source: fragment({ bytes: prism }),
		inputs: { u_inputTexture: tone },
		uniforms: {
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			u_center: center,
			u_globalTransform: 1.6 * (speed === undefined ? 1 : 0.5 + 0.5 * speed),
			u_scaleStart: 1.02,
			u_scaleEnd: 0.98,
			u_offsetStart: center,
			u_offsetEnd: center,
			u_angleStart: 0,
			u_angleEnd: 0,
			u_smoothness: 1,
			u_fallOff: 0,
			u_weight: 1,
			u_colorStart: [1, 0, 0],
			u_colorMid: [0, 1, 0],
			u_colorEnd: [0, 0, 1],
		},
	});
	const start = wipe({
		...plan,
		layer: 0,
		id: "90501-effect0",
		rotation: 100,
		feather: 0.003,
	});
	const band = wipe({
		...plan,
		layer: start,
		id: "90501-effect1",
		rotation: -80,
		feather: 0.003,
	});
	const lit = graph.stage({
		source: fragment({ bytes: gain }),
		inputs: { u_inputTexture: band },
		uniforms: { u_intensity: 0.072 },
	});
	const bright = saturation({ layer: lit, value: 0.19 });
	const shade = shadowPass({
		...plan,
		layer: bright,
		mask: -1,
		materials,
		angle: 135,
		distance: 30,
		radius: 17,
		opacity: 0.4,
	});
	const background = graph.place({
		layer: -2,
		fit: "fill",
		over: { background: highlight },
	});
	return graph.place({
		layer: shade,
		pose: { scale: 1.10850694444445 },
		over: { background },
	});
}
const plans = {
	"haze-wipe": haze,
	"ramped-wipe": ramped,
	"slide-strip": slide,
	"rotating-strip": rotating,
};
export function wipeGraph({
	kind,
	width,
	height,
	values,
	animation,
	materials,
}: Pick<WipePlan, "width" | "height" | "values" | "materials"> & {
	kind: WipeKind;
	animation: LayerSession["data"]["animation"];
}) {
	const graph = layerGraph({ width, height });
	const layer = plans[kind]({
		width,
		height,
		values,
		graph,
		materials,
		track: layerAnimation({ animation }),
	});
	graph.stage(sourceOverStage({ layer }));
	return graph;
}
export function wipeDuration({ kind }: { kind: WipeKind }) {
	return kind === "slide-strip" ? 89 / 30 : 3;
}
export function openWipe({
	kind,
	...session
}: LayerSession & { kind: WipeKind }) {
	const { width, height, data, values } = session;
	const graph = wipeGraph({
		kind,
		width,
		height,
		values,
		animation: data.animation,
		materials: materialStages(session),
	});
	return openLayerSession({
		...session,
		graph,
		premultiply: kind === "slide-strip" ? "biankuang.png" : undefined,
		timing: {
			speed: values[0],
			duration: wipeDuration({ kind }),
		},
	});
}
