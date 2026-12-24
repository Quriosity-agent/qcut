import { layerGraph } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { pairedShaders } from "./layer-vertex.js";
import { materialStages, fragment } from "./seek-graph.js";
import {
	camcorderLowPass,
	camcorderLabels,
	camcorderNoise,
} from "./seek-camcorder.js";
import { compositeLastLayer } from "./source-composite.js";
import { SEEK_DISC_PRESETS } from "./seek-disc-presets.js";
export type DiscKind = (typeof SEEK_DISC_PRESETS)[number]["kind"];
export function isDisc(kind: string): kind is DiscKind {
	return SEEK_DISC_PRESETS.some((p) => p.kind === kind);
}
export function discControls({ values }: Pick<LayerSession, "values">) {
	const [texture, sticker = 1, intensity, filter] = values;
	return {
		wear: texture ?? 0.5,
		sticker,
		intensity: intensity ?? 1,
		filter: filter ?? 1,
		lens: intensity === undefined ? 3 : intensity * 1.144 * 3.6,
		edge: filter === undefined ? 1.5 : filter * 1.5 * 0.7,
		grain: texture === undefined ? 5 : texture * 5,
	};
}
export function openDisc(session: LayerSession & { kind: DiscKind }) {
	const { width, height } = session;
	const stages = materialStages(session);
	const graph = layerGraph({ width, height });
	const { wear, sticker, intensity, filter, lens, edge, grain } =
		discControls(session);
	const plan = { width, height, graph, materials: stages };
	let layer = camcorderLowPass({
		...plan,
		layer: 0,
		blur: 0.8 * intensity,
		step: 2 * intensity,
		sharpness: 7 * intensity,
	});
	// The edge prepass keeps its portrait render target for landscape inputs too.
	const size = { width: 429, height: 762 };
	const dx = 0.00277778,
		dy = 0.00138889;
	let edgeLayer = graph.stage({
		...size,
		...pairedShaders({ fragment: stages[4], vertex: stages[18] }),
		inputs: { inputImageTexture: layer },
		uniforms: { edgeRange: 1.8, recScreenHight: dy, recScreenWidth: dx },
	});
	const blur = pairedShaders({ fragment: stages[5], vertex: stages[19] });
	for (const [index, blurRange] of [2, 2, 1, 1].entries()) {
		edgeLayer = graph.stage({
			...size,
			...blur,
			inputs: { inputImageTexture: edgeLayer },
			uniforms: {
				recScreenWidth: index % 2 ? 0 : dx,
				recScreenHight: index % 2 ? dy : 0,
				blurRange,
			},
		});
	}
	layer = graph.stage({
		source: fragment({ bytes: stages[6] }),
		inputs: { baseTex: layer, edgeTex: edgeLayer },
		uniforms: {
			u_AlbedoColor1: [0.99999, 0.99999, 1, 1],
			edgeInt: edge,
			cutoff: 0.8,
			bloomInt: 4,
		},
	});
	layer = camcorderNoise({
		...plan,
		layer,
		bytes: stages[7],
		grain,
		scale: 1,
		texture: -1,
	});
	layer = camcorderLowPass({
		...plan,
		layer,
		blur: 0.6 * wear,
		step: 0.261,
		sharpness: 5 * wear,
		verticalOnly: true,
	});
	layer = graph.stage({
		source: fragment({ bytes: stages[8] }),
		inputs: { inputImageTexture: layer, inputImageTexture2: -2 },
		uniforms: { uniAlpha: filter },
	});
	const screen = { texW: width, texH: height, circleSize: 1.5 };
	const lensParams: Record<string, number>[] = [
		{ R: 1, p: 1, value: 15, distortion: 193.447189 },
		{ R: 0.4875, value: lens },
		{ lightSize: 0.8, blurSize: -4 },
		{ blurSize: -4 },
		{ blurSize: 0.1 },
	];
	for (const [k, params] of lensParams.entries()) {
		layer = graph.stage({
			source: fragment({ bytes: stages[9 + k] }),
			inputs: { inputImageTexture: layer },
			uniforms: { ...screen, ...params },
		});
	}
	layer = graph.stage({
		...pairedShaders({ fragment: stages[14], vertex: stages[20] }),
		inputs: { inputImageTexture: layer, sucaiTexture: -3, maskTexture: -4 },
		uniforms: { ...screen, changSize: 0.62 },
	});
	layer = camcorderLabels({
		...plan,
		layer,
		opacity: sticker,
		materials: stages.slice(15),
		first: -5,
	});
	const border = fragment({ bytes: stages[17] }).replace(
		/void\s+main\s*\(/,
		"void border("
	);
	graph.stage({
		source:
			border +
			`
 uniform sampler2D base;
 void main(){
 border();
 pixel=pixel+texture(base,vUv)*(1.-pixel.a);
 }`,
		inputs: { _MainTex: -9, base: layer },
		uniforms: { myalpha: sticker },
	});
	compositeLastLayer({ graph });
	return openLayerSession({
		...session,
		graph,
		premultiply: { name: "*", rounding: "byte" },
	});
}
