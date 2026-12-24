import { extractionClock } from "./extraction-clock.js";
import { signalPass } from "./layer-album-signal.js";
import { gaussianPass } from "./layer-blur.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { filmLut } from "./layer-film-lut.js";
import { filmGrain } from "./layer-grain.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { LAYER_VHS_PRESETS } from "./layer-vhs-presets.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
export type VhsKind = (typeof LAYER_VHS_PRESETS)[number]["kind"];
export function isVhs(kind: string): kind is VhsKind {
	return LAYER_VHS_PRESETS.some((p) => p.kind === kind);
}
export function vhsLevels({ values }: Pick<LayerSession, "values">) {
	const [
		texture = 1 / 3,
		noise = 0.5,
		animation = 0,
		number,
		filter = 2 / 3,
		color = 1,
	] = values;
	return {
		fps: number === undefined ? 25 : 20 + 30 * number,
		tiles: Math.floor(300 * (1 + 1.7 * animation)),
		intensity: noise * 0.03,
		moire: 0.87 * texture,
		strength: filter * 1.8,
		color,
	};
}
export function tapeSeed({ seconds }: { seconds: number }) {
	return (Math.round(seconds * 1e6) % 100000) / 1000;
}
function tape({
	graph,
	session,
	stages,
}: {
	graph: LayerGraph;
	session: LayerSession;
	stages: Buffer[];
}) {
	const [horizontal, vertical, noise] = stages;
	const [table, edge, alpha, x, y] = stages.slice(11);
	const { tiles, intensity, moire, strength, color } = vhsLevels(session);
	const screen = screenParams(session);
	const mosaic = { u_ScreenParams: screen, u_horz: tiles, u_vert: tiles };
	const rows = graph.stage({
		source: fragment({ bytes: horizontal }),
		inputs: { u_inputTexture: 0 },
		uniforms: mosaic,
	});
	const blocks = graph.stage({
		source: fragment({ bytes: vertical }),
		inputs: { u_inputTexture: rows },
		uniforms: { ...mosaic, u_sharp: 0 },
	});
	const grain = filmGrain({
		...session,
		graph,
		layer: blocks,
		bytes: noise,
		scale: 0.2,
		intensity,
		combine: 4,
		seed: tapeSeed,
		brightness: 0.38,
	});
	const signal = signalPass({
		...session,
		graph,
		stages: stages.slice(3, 11),
		source: grain,
		quality: () => 0.2,
		strength,
		sharpen: 0.03,
		size: 5,
		noise: 0.01,
		seed: () => 38,
		hue: () => 0.08,
		moire: () => moire,
		moireSize: 0.89,
		moireSpeed: 1,
	});
	const graded = filmLut({
		graph,
		bytes: table,
		layer: 0,
		table: -2,
		amount: color,
	});
	const outline = graph.stage({
		source: fragment({ bytes: edge }),
		inputs: { inputImageTexture: graded },
		uniforms: {
			u_ScreenParams: screen,
			grayColor: 0,
			lowerLimit: 1,
			upperLimit: 1,
			brightness: 1,
		},
	});
	const unmult = graph.stage({
		source: fragment({ bytes: alpha }),
		inputs: { u_inputTex: outline },
		uniforms: { u_unmult: 1 },
	});
	const glow = gaussianPass({
		...session,
		graph,
		layer: unmult,
		strength: 100,
		maximum: 100,
		x,
		y,
	});
	return graph.blend({
		background: signal,
		foreground: glow,
		opacity: 0.5,
		mode: "multiply",
	});
}
export function openVhs(session: LayerSession & { kind: VhsKind }) {
	const graph = layerGraph(session);
	const stages = materialStages(session);
	const capture = extractionClock(vhsLevels(session));
	// The read slot follows the visibility clock. Both must use the same capture decision.
	let update = false;
	const captureLayer = graph.during({
		visible: (frame) => {
			update = capture(frame);
			return update;
		},
		render: () => tape({ session, graph, stages }),
	});
	const held = graph.stage({
		source: fragment({ bytes: stages[16] }),
		inputs: {},
		history: { u_InputTexture: { cache: 0, age: 1 } },
		uniforms: {},
		clock: () => [0, 0, Number(update), 1],
	});
	graph.stage(sourceOverStage({ layer: held }));
	return openLayerSession({
		...session,
		graph,
		captureLayer,
		timing: { duration: 5 },
	});
}
