import { glowEdges } from "./layer-fxaa.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import { animated } from "./seek-imaging-stages.js";
import { SEEK_HDR_PRESETS } from "./seek-hdr-presets.js";
import { edgeSharpen, screenParams } from "./seek-edge-pass.js";
export type HdrKind = (typeof SEEK_HDR_PRESETS)[number]["kind"];
export function isHdr(kind: string): kind is HdrKind {
	return SEEK_HDR_PRESETS.some((p) => p.kind === kind);
}

export function hdrPulse({
	animation,
	values,
}: {
	animation?: Buffer | null;
	values: LayerSession["values"];
}) {
	const [light = 0, , , , , , speed = 0] = values;
	const flicker = animated({ animation })({
		name: "ADBE_IE_6bef21f3d8718ceb19fdaaf-0001_0_0",
	});
	const duration = 6 / (1.5 * speed + 0.5);
	return ({ seconds }: FrameTime) => {
		const time = Math.round(seconds * 1e6) / 1e6;
		return (
			light * 2 +
			(flicker({ frame: ((time % duration) / duration) * 90 }) - 1.4) * speed
		);
	};
}
export function openHdr(session: LayerSession & { kind: HdrKind }) {
	const { width, height, values, data } = session;
	const materials = materialStages(session);
	const graph = layerGraph({ width, height });
	const plan = { width, height, graph };
	const [, range = 0, size = 0.7, sharp = 0.7, paper = 0, blur] = values;
	const base = graph.stage({
		source: fragment({ bytes: materials[0] }),
		inputs: { u_albedo: 0, filterTex: -1 },
		uniforms: { uniAlpha: range },
	});
	const light = edgeSharpen({
		...plan,
		materials: materials.slice(1, 4),
		layer: base,
		samples: Math.floor(80 * size),
		quantity: 6 * sharp,
	});
	// The second sharpening composite has zero gain and preserves the first pass byte for byte.
	const layer = graph.stage({
		source: fragment({ bytes: materials[4] }),
		inputs: { u_albedo: light, tex1: -2, tex2: -3 },
		uniforms: {
			u_ScreenParams: screenParams(plan),
			radius: 3,
			blurStep: 1,
			u_intensity: 1,
			T: blur === undefined ? 25 : 2 + 33 * blur,
			alpha: paper,
		},
	});
	const span = Math.min(width, 360);
	const fx = splitChannelGlow({
		plan,
		layer,
		materials: [...materials.slice(5, 10), glowEdges({ bytes: materials[10] })],
		size: {
			width: span,
			height: Math.max(1, Math.floor((height * span) / width)),
		},
		brightness: hdrPulse({ animation: data.animation, values }),
		threshold: 1 - range,
		spread: 0.1,
		quality: 29.8,
		mirror: true,
		color: [0.99999982, 1, 0.99999],
	});
	graph.stage(sourceOverStage({ layer: fx }));
	return openLayerSession({
		...session,
		graph,
		premultiply: { name: "*", rounding: "byte" },
	});
}
