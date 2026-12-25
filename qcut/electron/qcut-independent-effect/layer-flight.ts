import { glowCurtain, curtainSession } from "./layer-flight-curtain.js";
import { chromaticFlight } from "./layer-flight-chromatic.js";
import { flashFlight } from "./layer-flight-shutter.js";
import { LAYER_FLIGHT_CURTAIN_PRESETS } from "./layer-flight-curtain-presets.js";
import { LAYER_FLIGHT_CASCADE_PRESETS } from "./layer-flight-cascade-presets.js";
import { rebound } from "./layer-flight-rebound.js";
import { prismShake } from "./layer-flight-prism.js";
import { orbitGlow } from "./layer-flight-spin.js";
import { blinkFocus } from "./layer-flight-blink.js";
import { defocusDrift } from "./layer-flight-drift.js";
import { smoothFlight, smoothFlightSession } from "./layer-flight-smooth.js";
import { spiralFlight } from "./layer-flight-curve.js";
import { splitCrop } from "./layer-flight-split.js";
import { turnShiver } from "./layer-flight-shiver.js";
import { bokehOpening } from "./layer-flight-bokeh.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { materialStages } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";
import { LAYER_FLIGHT_PRESETS } from "./layer-flight-presets.js";

const flightPresets = [
	...LAYER_FLIGHT_PRESETS,
	...LAYER_FLIGHT_CASCADE_PRESETS,
	...LAYER_FLIGHT_CURTAIN_PRESETS,
] as const;
export type FlightKind = (typeof flightPresets)[number]["kind"];
export function isFlight(kind: string): kind is FlightKind {
	return flightPresets.some((p) => p.kind === kind);
}
export interface FlightPlan {
	graph: LayerGraph;
	frameRate?: number;
	kind: FlightKind;
	width: number;
	height: number;
	values: LayerSession["values"];
	animation?: Buffer | null;
	stages: readonly Buffer[];
}

const builders = {
	"glow-curtain": glowCurtain,
	"color-shake": chromaticFlight,
	"flash-flight": flashFlight,
	"glow-rebound": rebound,
	"prism-shake": prismShake,
	"orbit-glow": orbitGlow,
	"blink-focus": blinkFocus,
	"defocus-drift": defocusDrift,
	"smooth-flight": smoothFlight,
	"spiral-flight": spiralFlight,
	"turn-shiver": turnShiver,
	"split-crop": splitCrop,
	"square-bokeh": bokehOpening,
	"vertical-bokeh": bokehOpening,
};
export function flightGraph({ kind, ...plan }: Omit<FlightPlan, "graph">) {
	const graph = layerGraph(plan);
	const timing = builders[kind]({ ...plan, kind, graph });
	compositeLastLayer({
		graph,
		topDown: kind === "prism-shake" || kind === "orbit-glow",
	});
	return { graph, timing };
}
export async function openFlight({
	kind,
	...session
}: LayerSession & { kind: FlightKind }) {
	const { width, height, values, data } = session;
	const plan = flightGraph({
		frameRate: session.frameRate,
		kind,
		width,
		height,
		values,
		animation: data.animation,
		stages: materialStages(session),
	});
	const renderer = await openLayerSession({ ...session, ...plan });
	if (kind === "glow-curtain")
		return curtainSession({ renderer, speed: values[1] });
	if (kind !== "smooth-flight") return renderer;
	return smoothFlightSession({ renderer, session });
}
