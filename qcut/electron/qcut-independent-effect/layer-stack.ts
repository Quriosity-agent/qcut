import { layerGraph } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { LAYER_PRESETS } from "./layer-presets.js";
export type LayerKind = (typeof LAYER_PRESETS)[number]["kind"];
export function isLayerStack(kind: string): kind is LayerKind {
	return LAYER_PRESETS.some((p) => p.kind === kind);
}
const anchors = [
	{ aspect: 9 / 16, scale: 1.4, front: 492 / 720, sparkles: 507 / 720 },
	{ aspect: 3 / 4, scale: 1.1, front: 523 / 720, sparkles: 503 / 720 },
	{ aspect: 1, scale: 1.2, front: 460 / 720, sparkles: 415 / 720 },
	{ aspect: 4 / 3, scale: 1.05, front: 462 / 720, sparkles: 453 / 720 },
	{ aspect: 16 / 9, scale: 1, front: 413 / 720, sparkles: 409 / 720 },
	{ aspect: 2, scale: 1.14, front: 357 / 640, sparkles: 369 / 720 },
];
export function envelopeLayout({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	const aspect = width / height;
	return anchors.reduce((a, b) =>
		Math.abs(aspect - a.aspect) < Math.abs(aspect - b.aspect) ? a : b
	);
}
export function openLayerStack({
	kind,
	...session
}: LayerSession & { kind: LayerKind }) {
	const {
		width,
		height,
		profile,
		values: [speed, amount],
	} = session;
	const graph = layerGraph({ width, height });
	let clips = profile.clips ?? [];
	const aspect = width / height;
	const fit = aspect >= 0.875 && aspect < 7 / 6 ? "fill" : "stretch";
	switch (kind) {
		case "snow-wipe": {
			const scale = 1.88 * (amount === undefined ? 1 : 0.7 + amount * 0.7);
			const field = graph.place({ layer: -1, pose: { scale }, fit });
			const snow = graph.blend({ background: 0, foreground: field });
			const dust = graph.place({ layer: -2, fit: "fill", edge: "tile" });
			graph.blend({ background: snow, foreground: dust, mode: "add" });
			break;
		}
		case "gift-curtain": {
			const drape = graph.place({ layer: -2, fit, edge: "tile" });
			const scene = graph.blend({ background: 0, foreground: drape });
			const message = graph.place({ layer: -1, fit: "fill", edge: "tile" });
			graph.blend({ background: scene, foreground: message });
			break;
		}
		case "red-envelopes": {
			const layout = envelopeLayout({ width, height });
			clips = [clips[layout.aspect > 1 ? 0 : 1], clips[2]];
			const plane = graph.place({
				layer: -1,
				fit: "fit",
				pose: { scale: layout.scale, pivotY: layout.front },
			});
			// Preserve fractional coverage when moving the packed video against the source.
			const scene = graph.blend({
				background: 0,
				foreground: plane,
				offset: [0, (1 - (amount ?? 1)) * 0.5],
			});
			const dust = graph.place({
				layer: -2,
				fit: "fit",
				pose: { pivotY: layout.sparkles },
			});
			graph.blend({ background: scene, foreground: dust, mode: "screen" });
			break;
		}
		case "butterfly-ring":
		case "rose-ring": {
			const petals = graph.place({ layer: -1, fit: "fill" });
			graph.blend({ background: 0, foreground: petals });
			break;
		}
	}
	return openLayerSession({
		...session,
		graph,
		clips,
		timing: { speed, loopStart: kind === "snow-wipe" ? 2.16129032258064 : 0 },
	});
}
