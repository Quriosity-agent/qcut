import { layerGraph } from "./layer-composition.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import { SEEK_BLOOM_PRESETS } from "./seek-bloom-presets.js";
export type BloomKind = (typeof SEEK_BLOOM_PRESETS)[number]["kind"];
export function isBloom(kind: string): kind is BloomKind {
	return SEEK_BLOOM_PRESETS.some((p) => p.kind === kind);
}
export function softLensGraph({
	width,
	height,
	values,
	materials,
}: Pick<LayerSession, "width" | "height" | "values"> & {
	materials: readonly Buffer[];
}) {
	const graph = layerGraph({ width, height });
	const plan = { graph, width, height };
	const [light = 0.7, threshold = 0.61, scale = 0.5, color = 0, filter = 1] =
		values;
	const size = {
		width: 360,
		height: Math.max(1, Math.floor((360 * height) / width)),
	};
	const grade = ({ layer, lut }: { layer: number; lut: number }) =>
		graph.stage({
			source: fragment({ bytes: materials[0] }),
			inputs: { u_src: layer, u_lut: lut },
			uniforms: { u_intensity: lut === -1 ? 1 : filter },
		});
	const base = grade({ layer: grade({ layer: 0, lut: -1 }), lut: -2 });
	const common = { plan, size, materials: materials.slice(1, 7) };
	const halo = splitChannelGlow({
		...common,
		layer: base,
		brightness: () => 0.4,
		threshold: 0.49,
		spread: 0.31,
		pattern: -5,
		color: 0,
	});
	const tone = grade({ layer: halo, lut: -3 });
	const lit = splitChannelGlow({
		...common,
		layer: tone,
		threshold,
		spread: 0.2 * scale,
		channels: [1.29, 1.2, 0.02],
		brightness: () => (3.6 * light) / 0.7,
		pattern: -6,
		color,
	});
	const graded = grade({ layer: lit, lut: -4 });
	const layer = graph.stage({
		source: fragment({ bytes: materials[7] }),
		inputs: { u_src: 0, u_dst: graded },
		uniforms: {},
	});
	graph.stage(sourceOverStage({ layer }));
	return graph;
}
export function openBloom(session: LayerSession & { kind: BloomKind }) {
	const graph = softLensGraph({
		...session,
		materials: materialStages(session),
	});
	return openLayerSession({ ...session, graph });
}
