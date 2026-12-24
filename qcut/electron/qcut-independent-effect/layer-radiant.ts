import { boundedFxaa } from "./layer-fxaa.js";
import { LAYER_RADIANT_PRESETS } from "./layer-radiant-presets.js";
import type { AlbumPlan } from "./layer-album.js";
import { layerAnimation } from "./layer-animation.js";
import { layerLayout } from "./layer-layout.js";
import { radianceGlow } from "./layer-radiance.js";
import { gaussianPass } from "./layer-blur.js";
import { layerGraph } from "./layer-composition.js";
import {
	openLayerSession,
	type LayerSession,
	imageIndex,
} from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
export type RadiantKind = (typeof LAYER_RADIANT_PRESETS)[number]["kind"];
export function isRadiant(kind: string): kind is RadiantKind {
	return LAYER_RADIANT_PRESETS.some((p) => p.kind === kind);
}

export function heartCurtain(plan: AlbumPlan) {
	const { width, height, graph, stages } = plan;
	const layout = layerLayout(plan);
	const track = layerAnimation(plan);
	const glow = radianceGlow({
		...plan,
		layer: 0,
		materials: stages,
		threshold: 0.63,
		exposure: 0.35,
	});
	const overlay = layout.place({ id: 138, layer: -2 });
	const x = graph.stage({
		source: fragment({ bytes: stages[3] }),
		inputs: { u_inputTexture: overlay },
		uniforms: {
			u_radiusX: 50 / width,
			u_sigmaX: 20 / width,
			u_dx: 50 / 15 / width,
		},
	});
	const mask = graph.stage({
		source: fragment({ bytes: stages[4] }),
		inputs: { u_inputTexture: overlay, u_albedo: x },
		uniforms: {
			u_radiusY: 50 / height,
			u_sigmaY: 20 / height,
			u_dy: 50 / 15 / height,
			u_threshold: 0,
			u_intensity: 1,
		},
	});
	const base = graph.blend({ background: glow, foreground: mask });
	const { name, fit, edge, pose } = layout.placement({ id: 274 });
	const prefix = "LumiAnimSeqLoadAndCrop_274-effect0#";
	const position = prefix + "position_" + name + "#vector";
	const tx = track({ name: position }),
		ty = track({ name: position, axis: 1 }),
		scale = track({ name: prefix + "scale_" + name + "#number" });
	const stamp = graph.place({
		layer: -1,
		fit,
		edge,
		pose: (f) => ({ ...pose, x: tx(f), y: ty(f), scale: scale(f) }),
	});
	const halo = gaussianPass({
		...plan,
		layer: stamp,
		strength: 30,
		maximum: 30,
		x: stages[5],
		y: stages[6],
	});
	return graph.blend({
		background: base,
		foreground: halo,
		mode: "soft-light",
	});
}
export function metroDoors(plan: AlbumPlan) {
	const { width, height, graph, values, stages } = plan;
	const track = layerAnimation(plan);
	const blur = track({
		name: "LumiGaussianBlur_27-effect0#blurIntensity#number",
	});
	const input = gaussianPass({
		...plan,
		layer: 0,
		strength: blur,
		maximum: 25,
		x: stages[3],
		y: stages[4],
	});
	const base = radianceGlow({
		...plan,
		layer: input,
		materials: stages,
		threshold: 0.5,
		exposure: 0.6 * (values[1] ?? 0.5),
	});
	const { place } = layerLayout(plan);
	const door = place({ id: 1185, layer: -2 });
	const lit = graph.stage({
		source: fragment({ bytes: stages[5] }),
		inputs: { u_inputTexture: door },
		uniforms: { u_intensity: 0.075 },
	});
	const color = graph.stage({
		source: fragment({ bytes: stages[6] }),
		inputs: { u_inputTexture: lit },
		uniforms: { u_intensity: 1.12 },
	});
	const scene = graph.blend({ background: base, foreground: color });
	const frame = place({ id: 32, layer: -1 });
	const smooth = graph.stage({
		source: boundedFxaa({ bytes: stages[7] }),
		inputs: { inputImageTexture: frame },
		uniforms: { FBS: [width, height] },
	});
	return graph.blend({ background: scene, foreground: smooth });
}
export async function openRadiant({
	kind,
	...session
}: LayerSession & { kind: RadiantKind }) {
	const { width, height, data, values } = session;
	const [speed] = values;
	const graph = layerGraph({ width, height });
	const plan = {
		graph,
		width,
		height,
		animation: data.animation,
		values,
		stages: materialStages(session),
	};
	const heart = kind === "heart-curtain";
	const layer = heart ? heartCurtain(plan) : metroDoors(plan);
	graph.stage(sourceOverStage({ layer }));
	return openLayerSession({
		...session,
		graph,
		timing: { speed, duration: heart ? 89 / 30 : 3 },
		premultiply: "*",
		images: ({ time }) => {
			const last = imageIndex({ time, span: 3, fps: 30, frames: 90 });
			return heart
				? [last]
				: [last, imageIndex({ time, span: 91 / 30, fps: 30, frames: 90 })];
		},
	});
}
