import { layerGraph } from "./layer-composition.js";
import { deepGlow } from "./layer-footage-glow.js";
import { gradeLayer } from "./layer-grade.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { LAYER_STARS_PRESETS } from "./layer-stars-presets.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
export type StarsKind = (typeof LAYER_STARS_PRESETS)[number]["kind"];
export function isStars(kind: string): kind is StarsKind {
	return LAYER_STARS_PRESETS.some((p) => p.kind === kind);
}
export function openStars(session: LayerSession & { kind: StarsKind }) {
	const graph = layerGraph(session);
	const stages = materialStages(session);
	const stars = graph.stage({
		source: fragment({ bytes: stages[0] }),
		inputs: { u_seqTexture: -6 },
		uniforms: {
			u_yFlip: 1,
			u_convertAlpha: 0,
			u_ScreenParams: screenParams(session),
			u_scale: [1, 1],
			u_rotation: 0,
			u_position: [0, 0],
			u_pivot: [0, 0],
			u_seqTexSize: [500, 500],
			u_cropType: 1,
			u_edgeType: 3,
			u_opacity: 1,
		},
	});
	const bloom = deepGlow({
		...session,
		graph,
		layer: stars,
		stages: stages.slice(1, 6),
		radius: 80,
		exposure: 1.49,
		threshold: 0.39,
		thresholdSmooth: 0.77,
	});
	const night = gradeLayer({
		...session,
		graph,
		layer: 0,
		materials: stages.slice(6),
		lut: -5,
		curves: [-1, -2, -3, -4],
		parameters: {
			intensityBrightness: -1,
			intensityContrast: 0.42,
			intensityHighlight: 0.54,
			intensityTemperature: 0.59,
			intensitySaturation: 0.02,
			intensityLightSensation: -0.52,
			intensityExposure: -0.26,
		},
		strength: 0.5,
	});
	const image = graph.blend({
		background: night,
		foreground: bloom,
		mode: "add",
	});
	graph.stage(sourceOverStage({ layer: image }));
	return openLayerSession({
		...session,
		graph,
		timing: { speed: session.values[0] },
	});
}
