import { gradeLayer } from "./layer-grade.js";
import { wipe } from "./layer-wipe.js";
import { LAYER_INSTANT_PRESETS } from "./layer-instant-presets.js";
import { layerAnimation } from "./layer-animation.js";
import { layerGraph } from "./layer-composition.js";
import { circularBokeh } from "./layer-circular-bokeh.js";
import { filmGrain } from "./layer-grain.js";
import { edgeFade } from "./layer-vignette.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";
export type InstantKind = (typeof LAYER_INSTANT_PRESETS)[number]["kind"];
export function isInstant(kind: string): kind is InstantKind {
	return LAYER_INSTANT_PRESETS.some((p) => p.kind === kind);
}
export function instantGraph({
	width,
	height,
	animation,
	values,
	stages,
}: Pick<LayerSession, "width" | "height" | "values"> & {
	animation?: Buffer | null;
	stages: readonly Buffer[];
}) {
	const [, size = 0.5, intensity = 0.5, filter = 0.5] = values;
	const graph = layerGraph({ width, height });
	const track = layerAnimation({ animation });
	const aspect = Math.min(width, height) / Math.max(width, height);
	const [u_midpoint, u_featherPivot, u_featherPower] = edgeFade({
		midpoint: 0.5,
		softness: 0.53,
		aspect,
	});
	const u_ScreenParams = [width, height, 1 + 1 / width, 1 + 1 / height];
	const shade = graph.stage({
		source: fragment({ bytes: stages[0] }),
		inputs: { u_inputTexture: 0 },
		uniforms: {
			u_ScreenParams,
			u_geometricMeanSize: Math.sqrt(width * height) / aspect ** 0.25,
			u_center: [0.5, 0.5],
			u_roundness: -0.2,
			u_halfDiagonalLength: Math.SQRT1_2,
			u_midpoint,
			u_featherPower,
			u_featherPivot,
			u_highlight: 0,
			u_opacity: 0.396297783,
			u_transparent: 0,
			u_color: [131 / 255, 131 / 255, 131 / 255],
		},
	});
	const plan = { width, height, graph };
	const grain = filmGrain({
		...plan,
		layer: shade,
		bytes: stages[1],
		scale: 0.2,
		combine: 4,
		intensity: 0.05,
		reduction: { quality: 0.1, bytes: stages[11] },
	});
	const blurred = circularBokeh({
		...plan,
		layer: grain,
		materials: stages.slice(2),
		strength: track({
			name: "LumiBokehBlurDeprecated_2212-effect2#sample#number",
		}),
	});
	const wiped = wipe({
		...plan,
		track,
		values,
		materials: [stages[6]],
		layer: blurred,
		id: "2212-effect3",
		rotation: 180,
		feather: track({ name: "LumiLinearWipe_2212-effect3#feather#number" }),
	});
	const muted = graph.stage({
		source: fragment({ bytes: stages[7] }),
		inputs: { u_inputTexture: wiped },
		uniforms: { u_intensity: 1 - 0.6 * filter },
	});
	const background = gradeLayer({
		...plan,
		layer: muted,
		materials: stages.slice(8),
		lut: -1,
		curves: [-2, -3, -4, -5],
		parameters: {
			intensityShadow: -0.05,
			intensityHighlight: 0.05,
			intensityTemperature: -0.2 * filter,
			intensityTone: 0.05,
			intensityLightSensation: 0.15,
		},
		strength: 0.5,
	});
	graph.place({
		layer: -6,
		pose: {
			y: 1 - 956 / 1920,
			scale: ((1 + (1.89930555555556 - 1) * size * 2) * 576) / 1080,
			opacity: Math.min(1, intensity * 2),
		},
		over: { background },
	});
	compositeLastLayer({ graph });
	return graph;
}
export function openInstant(session: LayerSession & { kind: InstantKind }) {
	const [speed] = session.values;
	const graph = instantGraph({
		...session,
		animation: session.data.animation,
		stages: materialStages(session),
	});
	return openLayerSession({
		...session,
		graph,
		timing: { duration: 3 - 0.00001, speed },
		premultiply: "bk.png",
	});
}
