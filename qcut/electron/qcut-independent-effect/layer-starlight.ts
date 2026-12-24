import { layerAnimation } from "./layer-animation.js";
import { layerGraph } from "./layer-composition.js";
import { brightnessUniform } from "./layer-festival.js";
import { deepGlow } from "./layer-footage-glow.js";
import { layerLayout } from "./layer-layout.js";
import { orbitLayer, orbitTransform } from "./layer-orbit.js";
import { type LayerSession, openLayerSession } from "./layer-session.js";
import { LAYER_STARLIGHT_PRESETS } from "./layer-starlight-presets.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";

export type StarlightKind = (typeof LAYER_STARLIGHT_PRESETS)[number]["kind"];
export function isStarlight(kind: string): kind is StarlightKind {
	return LAYER_STARLIGHT_PRESETS.some((p) => p.kind === kind);
}
export function rayControls({ values }: Pick<LayerSession, "values">) {
	const [, exposure, soft, amount] = values;
	return {
		opacity: amount ?? 1,
		exposure: 1.27 * (exposure === undefined ? 1 : exposure * 1.25),
		radius: 110 * (soft === undefined ? 1 : soft + 0.2),
	};
}
export function openStarlight({
	kind,
	...session
}: LayerSession & { kind: StarlightKind }) {
	const { data, width, height, values } = session;
	const graph = layerGraph({ width, height });
	const layout = layerLayout({
		animation: data.animation,
		width,
		height,
		graph,
	});
	const stages = materialStages(session);
	const [speed] = values;
	const plan = { graph, width, height, stages };
	if (kind === "opening-stars") {
		const fade = layerAnimation(data)({
			name: "LumiLayer_109-trs-blend#opacity#number",
		});
		const layer = graph.stage({
			source: fragment({ bytes: stages[5] }),
			inputs: { u_inputTexture: layout.place({ id: 109, layer: -1 }) },
			uniforms: { u_intensity: brightnessUniform({ level: 0.35 }) },
		});
		const foreground = deepGlow({
			...plan,
			layer,
			exposure: 1.63,
			radius: 50,
			quality: 0.4482315962942,
			iterations: 4,
			threshold: 0.94,
			ratio: 0.48,
			gamma: 2.28,
		});
		graph.blend({ background: 0, foreground, opacity: (f) => fade(f) * 0.01 });
	} else {
		const { opacity, exposure, radius } = rayControls({ values });
		const input = layout.place({ id: 735, layer: -1 });
		const light = graph.stage({
			source: fragment({ bytes: stages[5] }),
			inputs: { u_inputTex: input },
			uniforms: { u_unmult: 1 },
		});
		const pose = { graph, width, height, layer: light, bytes: stages[7] };
		const background = orbitLayer({
			...pose,
			alpha: opacity,
			clock: () => orbitTransform({ scale: -100, angle: 0 }),
		});
		const layer = orbitLayer({
			...pose,
			base: background,
			clock: () => orbitTransform({ scale: 110, angle: 0 }),
		});
		const foreground = deepGlow({
			...plan,
			layer,
			exposure,
			radius,
		});
		graph.blend({ background: 0, foreground });
	}
	graph.stage(sourceOverStage({ layer: graph.passes.length }));
	return openLayerSession({ ...session, graph, timing: { speed } });
}
