import type { AlbumPlan } from "./layer-album.js";
import { layerGraph } from "./layer-composition.js";
import { lightDiscs } from "./layer-disc-blur.js";
import { layerLayout } from "./layer-layout.js";
import {
	imageIndex,
	type LayerSession,
	openLayerSession,
} from "./layer-session.js";
import { LAYER_SHINE_PRESETS } from "./layer-shine-presets.js";
import { softGlow } from "./layer-soft-glow.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";

export type ShineKind = (typeof LAYER_SHINE_PRESETS)[number]["kind"];
export function isShine(kind: string): kind is ShineKind {
	return LAYER_SHINE_PRESETS.some((p) => p.kind === kind);
}

export function envelopeAssets({
	paper,
	seal,
	backdrop,
}: {
	paper: string;
	seal: string;
	backdrop: string;
}) {
	const image =
		(
			{
				"1_1": -1,
				"2_1": -2,
				"2.35_1": -3,
				"3_4": -4,
				"4_3": -4,
				"5.8": -5,
			} as Record<string, number>
		)[backdrop] ?? -6;
	const page = (
		{ "1_1": 0, "3_4": 1, "5.8": 2, "9_16": 3 } as Record<string, number>
	)[paper];
	if (!Number.isSafeInteger(page)) throw new Error("Missing envelope aspect.");
	const stamp =
		({ "9_16": 5, "3_4": 6, "5.8": 7 } as Record<string, number>)[seal] ?? 4;
	return { image, page, stamp };
}
function envelope(plan: AlbumPlan) {
	const { width, height, values, stages, graph } = plan;
	const [, soft = 0.5, noise = 0.5] = values;
	const grain = graph.stage({
		source: fragment({ bytes: stages[0], replace: { u_seed: "qClock.x" } }),
		inputs: { u_InputTexture: 0 },
		uniforms: {
			factor1: [1414 / 1000, 0.18, 0.42],
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			u_scale: 0.3,
			u_scaleR: 1,
			u_scaleG: 1,
			u_scaleB: 1,
			u_monochrome: 0,
			u_Brightness: 0,
			u_Contrast: 1,
			u_combine: 4,
			u_Saturation: 0.5,
			u_onlyNoise: 0,
			u_intensity: noise * 0.02,
			u_intensityR: 1,
			u_intensityG: 1,
			u_intensityB: 1,
		},
		clock: ({ seconds }) => [Math.round(seconds * 1e6) / 1e7],
	});
	const glow = softGlow({
		...plan,
		layer: grain,
		amount: 50,
		quality: 0.5,
		threshold: 0.5,
		exposure: soft * 0.8,
		materials: stages.slice(1),
	});
	const layout = layerLayout(plan);
	const { image, page, stamp } = envelopeAssets({
		backdrop: layout.placement({ id: 173 }).name,
		paper: layout.placement({ id: 47 }).name,
		seal: layout.placement({ id: 1365 }).name,
	});
	const base = layout.place({ layer: image, id: 173 });
	const paper = layout.place({ id: 47, layer: -7 });
	const seal = layout.place({ id: 1365, layer: -8 });
	const backdrop = graph.blend({ background: glow, foreground: base });
	const body = graph.blend({ background: backdrop, foreground: paper });
	const final = graph.blend({ background: body, foreground: seal });
	return { final, page, stamp };
}
export async function openShine({
	kind,
	...session
}: LayerSession & { kind: ShineKind }) {
	const { width, height, values, data } = session;
	const graph = layerGraph({ width, height });
	const plan = {
		graph,
		width,
		height,
		animation: data.animation,
		stages: materialStages(session),
		values,
	};
	const [speed] = values;
	if (kind === "color-lights") {
		graph.stage(sourceOverStage({ layer: lightDiscs(plan) }));
		return openLayerSession({
			...session,
			graph,
			timing: { duration: 3, speed },
			images: ({ time }) => [
				imageIndex({ time, span: 95 / 30, frames: 90, fps: 30 }),
			],
		});
	}
	const { final, page, stamp } = envelope(plan);
	graph.stage(sourceOverStage({ layer: final }));
	// The two packed-alpha movies share a frame rate but use different time remaps.
	const clips = [page, stamp].map((i, position) => {
		const clip = session.profile.clips?.[i];
		if (!clip) throw new Error("Missing envelope movie.");
		return { ...clip, keyDuration: position === 0 ? 30 / 7 : 3 };
	});
	return openLayerSession({
		...session,
		graph,
		clips,
		premultiply: "*",
		timing: { speed, duration: 89 / 30 },
	});
}
