import { LAYER_FINDER_PRESETS } from "./layer-finder-presets.js";
import { layerAnimation } from "./layer-animation.js";
import { circularBokeh } from "./layer-circular-bokeh.js";
import {
	layerGraph,
	layerShader,
	type FrameTime,
} from "./layer-composition.js";
import { nearestAspect } from "./layer-layout.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";

export type FinderKind = (typeof LAYER_FINDER_PRESETS)[number]["kind"];
export function isFinder(kind: string): kind is FinderKind {
	return LAYER_FINDER_PRESETS.some((p) => p.kind === kind);
}
const layouts = [
	"1_1",
	"9_16",
	"16_9",
	"5.8",
	"2_1",
	"3_4",
	"4_3",
	"1.85_1",
	"2.35_1",
];
export function finderAssets({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	const index = layouts.indexOf(
		nearestAspect({ aspect: width / height, choices: layouts })
	);
	return {
		index,
		stills: [index, index + layouts.length, index + 2 * layouts.length],
	};
}
export async function openFinder(session: LayerSession & { kind: FinderKind }) {
	const { width, height, data, profile, values } = session;
	const [speed] = values;
	const graph = layerGraph(session);
	const stages = materialStages(session);
	const track = layerAnimation(data);
	const { index, stills } = finderAssets(session);
	const clip = profile.clips?.[index];
	if (!clip) throw new Error("Missing viewfinder movie.");
	const strength = track({ name: "LumiBokehBlur_6769-effect0#sample#number" });
	const radial = track({ name: "LumiRadialBlur_6769-effect1#amount#number" });
	const scale = track({ name: "LumiLayer_6769-trs-blend#scale#vector" });
	const plate = ({
		layer,
		background,
	}: {
		layer: number;
		background?: number;
	}) =>
		graph.place({
			layer,
			fit: "fill",
			edge: "tile",
			...(background === undefined
				? {}
				: { pose: (f) => ({ opacity: active(f) }), over: { background } }),
		});
	const white = graph.stage({
		source: layerShader({ body: "void main(){pixel=vec4(1.);}" }),
		inputs: {},
		uniforms: {},
	});
	const active = ({ time }: FrameTime) => Number(time < 1.5);
	const shadow = plate({ layer: -1, background: white });
	const matte = plate({ layer: -2 });
	const opening = graph.blend({
		background: shadow,
		foreground: 0,
		opacity: active,
		mask: { layer: matte, mode: "luma" },
	});
	const softened = circularBokeh({
		graph,
		width,
		height,
		layer: 0,
		strength,
		materials: stages,
	});
	const blurred = graph.stage({
		source: fragment({
			bytes: stages[4],
			replace: { u_intensity: "qClock.x" },
		}),
		inputs: { u_inputTexture: softened },
		uniforms: {
			u_inverseGammaCorrection: 0,
			u_gamma: 2.2,
			u_blurType: 0,
			u_center: [0.5, 0.5],
			u_quality: 20,
			u_sampleScale: 8,
			u_sampleBias: 5,
			u_weightDecay: 1,
			u_normalizationSample: 50,
			u_dither: 0.5,
			u_borderType: 0,
			u_blurAlpha: 1,
		},
		clock: (f) => [radial(f) / 200],
	});
	const base = graph.place({
		layer: blurred,
		over: { background: opening },
		pose: (f) => ({ scale: scale(f) / 100, opacity: 1 - active(f) }),
	});
	const frame = graph.stage({
		source: fragment({ bytes: stages[5] }),
		inputs: { u_seqTexture: -4 },
		uniforms: {
			u_yFlip: 1,
			u_convertAlpha: 1,
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			u_scale: [1, 1],
			u_rotation: 0,
			u_position: [0, 0],
			u_pivot: [0, 0],
			u_seqTexSize: [clip.width / 2, clip.height],
			u_cropType: 1,
			u_edgeType: 0,
			u_opacity: 1,
		},
	});
	const sun = graph.blend({
		background: base,
		foreground: frame,
		mode: "screen",
		opacity: active,
	});
	const final = plate({ layer: -3, background: sun });
	graph.stage(sourceOverStage({ layer: final }));
	return openLayerSession({
		...session,
		profile: { ...profile, textures: stills.map((i) => profile.textures[i]) },
		data: { ...data, textures: stills.map((i) => data.textures[i]) },
		graph,
		clips: [{ ...clip, keyDuration: 1.5 }],
		timing: { speed, duration: 3 },
		premultiply: "*",
	});
}
