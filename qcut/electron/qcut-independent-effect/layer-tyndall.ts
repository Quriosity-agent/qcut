import { layerAnimation } from "./layer-animation.js";
import { keyedPlateFrame } from "./layer-video.js";
import { layerGraph } from "./layer-composition.js";
import { radialPass } from "./layer-radial.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { LAYER_TYNDALL_PRESETS } from "./layer-tyndall-presets.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
export type TyndallKind = (typeof LAYER_TYNDALL_PRESETS)[number]["kind"];
export function isTyndall(kind: string): kind is TyndallKind {
	return LAYER_TYNDALL_PRESETS.some((p) => p.kind === kind);
}
export function tyndallLevels({ values }: Pick<LayerSession, "values">) {
	const [
		texture = 1,
		filter,
		light = 0.5,
		blur = 0.5,
		range = 1 / 3,
		mask = 0.16,
		size = 1,
	] = values;
	return {
		texture,
		filter: filter === undefined ? 0.3 : 0.9 * filter,
		overlay: filter === undefined ? 0.2 : 0.2 * filter,
		ray: 110 * light,
		spin: 4 * blur,
		threshold: (600 * range) / 255,
		mask: 3 * mask,
		size,
	};
}
export function openTyndall(session: LayerSession & { kind: TyndallKind }) {
	const graph = layerGraph(session);
	const [extract, zoom, blend, plate, radial, matte, lut] =
		materialStages(session);
	const { threshold, texture, filter, overlay, ray, spin, mask, size } =
		tyndallLevels(session);
	const field = graph.place({
		layer: -1,
		fit: "fill",
		edge: "clamp",
		pose: { scale: mask },
	});
	const bright = graph.stage({
		source: fragment({ bytes: extract }),
		inputs: { u_InputTexture: 0 },
		uniforms: {
			u_BlackField: threshold,
			u_BlackSoft: 20 / 255,
			u_WhiteField: 1,
			u_WhiteSoft: 0,
			u_Reverse: 0,
		},
	});
	const shafts = radialPass({
		...session,
		graph,
		layer: bright,
		bytes: zoom,
		amount: () => ray,
		quality: 0.15,
		mode: 1,
		weight: 0.98,
		center: [0.9, 0.922222],
	});
	function combine({
		top,
		base,
		mode,
	}: {
		top: number;
		base: number;
		mode: number;
	}) {
		return graph.stage({
			source: fragment({ bytes: blend }),
			inputs: { u_SourceTexture: top, u_BaseTexure: base },
			uniforms: { u_BlendMode: mode, u_NeedBlend: 1, u_layerType: 0 },
		});
	}
	function crop({
		layer,
		side,
		opacity,
		scale = 1,
	}: {
		layer: number;
		side: number;
		opacity: number;
		scale?: number;
	}) {
		return graph.stage({
			source: fragment({ bytes: plate }).replace(
				"#define uv0 vUv",
				"#define uv0 vec2(vUv.x,1.-vUv.y)"
			),
			inputs: { u_inputTexture: layer, u_seqTexture: layer },
			uniforms: {
				u_ScreenParams: screenParams(session),
				u_convertAlpha: 0,
				u_seqTexSize: [side, side],
				u_scale: [scale, scale],
				u_cropType: Number(side > 1),
				u_edgeType: 0,
				u_opacity: opacity,
			},
		});
	}
	const base = combine({ top: shafts, base: 0, mode: 0 });
	const pattern = crop({
		layer: -4,
		side: 1080,
		scale: size,
		opacity: texture,
	});
	const scene = combine({ top: pattern, base, mode: 12 });
	const defocus = radialPass({
		...session,
		graph,
		layer: scene,
		bytes: radial,
		amount: () => spin,
		quality: 0.1,
		mode: 3,
		blurAlpha: false,
		border: 1,
	});
	const focus = graph.stage({
		source: fragment({ bytes: matte }),
		inputs: { u_InputTexture: scene, u_MaskTexture: field },
		uniforms: { u_MatteMode: 1 },
	});
	const mixed = combine({ top: focus, base: defocus, mode: 0 });
	const black = crop({ layer: -2, side: 1, opacity: overlay });
	const shaded = combine({ top: black, base: mixed, mode: 7 });
	const graded = graph.stage({
		source: fragment({ bytes: lut }),
		inputs: { inputImageTexture: shaded, inputImageTexture2: -3 },
		uniforms: { flipY: 0, uniAlpha: filter },
	});
	graph.stage(sourceOverStage({ layer: graded }));
	const clip = session.profile.clips?.[0];
	if (!clip) throw new Error("Missing beam plate.");
	const video = layerAnimation(session.data)({
		name: "LumiAnimSeqLoadAndCrop_216-effect0#seqTime#number",
	});
	return openLayerSession({
		...session,
		graph,
		video: (f) => [
			keyedPlateFrame({
				seconds: f.seconds,
				sourceTime: video(f),
				rate: 1,
				clip,
			}),
		],
	});
}
