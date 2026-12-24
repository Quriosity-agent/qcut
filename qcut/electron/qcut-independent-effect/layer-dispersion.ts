import { topDownSampler } from "./layer-sampling.js";
import { layerAnimation } from "./layer-animation.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { LAYER_DISPERSION_PRESETS } from "./layer-dispersion-presets.js";
import { projectionLayers } from "./layer-projection.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { strongSharpen } from "./layer-strong-sharpen.js";
import { inverseLensCoefficients } from "./lens-polynomial.js";
import { gaussianPass } from "./layer-blur.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage, topDownQuad } from "./source-composite.js";
export type DispersionKind = (typeof LAYER_DISPERSION_PRESETS)[number]["kind"];
export function isDispersion(kind: string): kind is DispersionKind {
	return LAYER_DISPERSION_PRESETS.some((p) => p.kind === kind);
}
export function dispersionLevels({ values }: Pick<LayerSession, "values">) {
	const [
		intensity = 0.2,
		chromatic = 0.5,
		range = 0.5,
		blur = 0.5,
		distortion = 0.125,
		sharpen = 0.2,
	] = values;
	const [k1, k2] = inverseLensCoefficients({ turn: (96 * distortion) / 180 });
	return {
		transform: 3.15 * intensity,
		start: 2.1 * chromatic,
		scale: 2.32 * range,
		radius: 174 * blur,
		amount: 2.5 * sharpen,
		k1,
		k2,
	};
}
export function dispersionFade({
	seconds,
	duration,
}: Pick<FrameTime, "seconds" | "duration">) {
	// The composition clock continues to three seconds on trimmed clips.
	const remaining =
		Math.max(3e6, Math.round(duration * 1e6)) - Math.round(seconds * 1e6);
	return Math.max(0, Math.min(1, remaining / (0.56315789473684 * 1e6)));
}
function maskedPrism(plan: Parameters<typeof fragment>[0]) {
	const source = fragment(plan);
	if (!source.includes("void main"))
		throw new Error("Missing dispersion entry point.");
	return (
		source.replace("void main", "void disperse") +
		`
uniform sampler2D qMask;
void main(){
 if(texture(qMask,vUv).a==1.){pixel=vec4(0.);return;}
 disperse();
}`
	);
}
export function openDispersion(
	session: LayerSession & { kind: DispersionKind }
) {
	const { width, height } = session;
	const graph = layerGraph(session);
	const [prism, mask, x, y, material, h, v, optics, edges] =
		materialStages(session);
	const { transform, start, scale, radius, amount, k1, k2 } =
		dispersionLevels(session);
	const screen = screenParams(session);
	const project = projectionLayers({ ...session, graph, bytes: material });
	const framing = layerAnimation(session.data)({
		name: "LumiLayer_132-trs#scale#vector",
	});
	const base = project({
		layer: 0,
		pose: (f) => ({ scaleX: framing(f) * 0.01 }),
	});
	const disk = graph.stage({
		source: fragment({ bytes: mask }),
		inputs: { u_seqTexture: -1 },
		uniforms: {
			u_yFlip: 1,
			u_convertAlpha: 0,
			u_ScreenParams: screen,
			u_scale: [1, 1],
			u_rotation: 0,
			u_position: [0, 0],
			u_pivot: [0, 0],
			u_seqTexSize: [400, 711],
			u_cropType: 0,
			u_edgeType: 0,
			u_opacity: 1,
		},
	});
	const soft = gaussianPass({
		...session,
		graph,
		layer: disk,
		x,
		y,
		strength: radius,
		maximum: radius,
	});

	const matte = project({ layer: soft, pose: { scaleX: scale } });
	const split = graph.stage({
		source: maskedPrism({
			bytes: prism,
			replace: { u_globalTransform: "qClock.x" },
		}),
		clock: (f) => [transform * dispersionFade(f)],
		inputs: { u_inputTexture: base, qMask: matte },
		uniforms: {
			u_ScreenParams: screen,
			u_center: [0.5, 0.5],
			u_scaleStart: start,
			u_scaleEnd: 1.24,
			u_angleStart: 0,
			u_angleEnd: 0,
			u_smoothness: 1,
			u_offsetStart: [0.5, 0.5],
			u_offsetEnd: [0.5, 0.5],
			u_colorStart: [1, 0, 0],
			u_colorMid: [0, 1, 0],
			u_colorEnd: [0, 0, 1],
			u_weight: 1,
			u_fallOff: 0,
		},
	});
	const mixed = graph.adjust({
		background: base,
		foreground: split,
		mask: matte,
		invert: true,
	});
	const crisp = strongSharpen({
		...session,
		graph,
		layer: mixed,
		materials: [h, v],
		range: 1.2,
		amount: (f) => Math.min(1, amount * dispersionFade(f)),
	});
	const curved = graph.stage({
		source: fragment({ bytes: optics }),
		vertex: topDownQuad,
		inputs: { u_inputTexture: crisp },
		uniforms: {
			u_center: [0.5, 0.5],
			u_fovXScale: 1,
			u_fovYScale: height / width,
			u_inverseLensDistortion: 1,
			u_distortParam1: k1,
			u_distortParam2: k2,
			u_fillBorders: 0,
		},
	});
	const result = graph.stage({
		source: topDownSampler({
			sampler: "u_inputTexture",
			source: fragment({ bytes: edges }),
		}),
		inputs: { u_inputTexture: curved },
		uniforms: { u_ScreenParams: screen },
	});
	const faded = graph.adjust({
		background: crisp,
		foreground: result,
		opacity: dispersionFade,
	});
	graph.stage(sourceOverStage({ layer: faded }));
	return openLayerSession({
		...session,
		graph,
		timing: { loopStart: 1.08778286047149 },
	});
}
