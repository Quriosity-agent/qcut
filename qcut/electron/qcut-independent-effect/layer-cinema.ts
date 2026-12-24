import { LAYER_CINEMA_PRESETS } from "./layer-cinema-presets.js";
import { layerAnimation } from "./layer-animation.js";
import { layerGraph } from "./layer-composition.js";
import { filmGrain } from "./layer-grain.js";
import { layerLayout } from "./layer-layout.js";
import {
	imageIndex,
	openLayerSession,
	type LayerSession,
} from "./layer-session.js";
import { softGlow } from "./layer-soft-glow.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";

export type CinemaKind = (typeof LAYER_CINEMA_PRESETS)[number]["kind"];
export function isCinema(kind: string): kind is CinemaKind {
	return LAYER_CINEMA_PRESETS.some((p) => p.kind === kind);
}
export function cinemaLevels({ values }: { values: LayerSession["values"] }) {
	const [, light, filter, noise] = values;
	return {
		exposure: 1.3 + (light ?? 0) * 2,
		opacity: filter === undefined ? 0.7 : filter * 1.4,
		grain: noise === undefined ? 0.08 : noise * 0.04,
	};
}

export async function openCinema(session: LayerSession & { kind: CinemaKind }) {
	const { width, height, data, values } = session;
	const [speed] = values;
	const graph = layerGraph(session);
	const stages = materialStages(session);
	const plan = { width, height, graph, animation: data.animation };
	const track = layerAnimation(plan);
	const layout = layerLayout(plan);
	const { exposure, opacity, grain } = cinemaLevels(session);
	const mask = {
		layer: layout.place({ id: 51, layer: -4 }),
		mode: "alpha" as const,
	};
	const desaturated = graph.stage({
		source: fragment({ bytes: stages[0] }),
		inputs: { u_inputTexture: 0 },
		uniforms: { u_intensity: 0.4 },
	});
	const dimmed = graph.stage({
		source: fragment({ bytes: stages[1] }),
		inputs: { u_inputTexture: desaturated },
		uniforms: { u_intensity: -0.27 },
	});
	const background = graph.blend({ background: dimmed, foreground: 0, mask });
	const filtered = graph.stage({
		source: fragment({ bytes: stages[2] }).replaceAll(
			/texture2D\(_p0, (_t[45])\)/g,
			"texture(_p0,vec2($1.x,1.-$1.y))"
		),
		inputs: { inputImageTexture: background, inputImageTexture2: -1 },
		uniforms: { uniAlpha: opacity },
	});
	const lit = softGlow({
		...plan,
		layer: filtered,
		materials: stages.slice(3),
		threshold: 0.76,
		thresholdHigh: 0.97,
		exposure,
		amount: 33,
		quality: 0.5,
	});
	const grainLayer = filmGrain({
		...plan,
		layer: lit,
		bytes: stages[7],
		combine: 0,
		scale: 0.3,
		intensity: grain,
	});
	let result = graph.adjust({
		background,
		foreground: grainLayer,
		mask: mask.layer,
	});
	for (const [id, layer] of [
		[59, -2],
		[61, -3],
	]) {
		const { name, fit, edge, pose } = layout.placement({ id });
		const channel =
			"LumiAnimSeqLoadAndCrop_" + id + "-effect0#position_" + name + "#vector";
		const x = track({ name: channel }),
			y = track({ name: channel, axis: 1 });
		result = graph.place({
			layer,
			fit,
			edge,
			flipY: false,
			pose: (f) => ({ ...pose, x: x(f), y: y(f) }),
			over: { background: result },
		});
	}
	graph.stage(sourceOverStage({ layer: result }));
	return openLayerSession({
		...session,
		graph,
		timing: { speed, duration: 89 / 30 },
		images: ({ time }) => [
			imageIndex({ time, span: 3.1, fps: 30, frames: 92 }),
		],
	});
}
