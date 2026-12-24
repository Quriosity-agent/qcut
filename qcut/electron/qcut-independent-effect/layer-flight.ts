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
import { sourceOverStage } from "./source-composite.js";
import { LAYER_FLIGHT_PRESETS } from "./layer-flight-presets.js";

export type FlightKind = (typeof LAYER_FLIGHT_PRESETS)[number]["kind"];
export function isFlight(kind: string): kind is FlightKind {
	return LAYER_FLIGHT_PRESETS.some((p) => p.kind === kind);
}
export interface FlightPlan {
	graph: LayerGraph;
	kind: FlightKind;
	width: number;
	height: number;
	values: LayerSession["values"];
	animation?: Buffer | null;
	stages: readonly Buffer[];
}

// Metal rasterizes from the top. Flipping the viewport before interpolating
// UV preserves the low bits used by chromatic noise and ray intersections.
const topDownQuad = `#version 410 core
out vec2 vUv;
void main(){
 vUv=vec2(1-(gl_VertexID&1),gl_VertexID>>1);
 gl_Position=vec4(2.*vUv-1.,0.,1.);
 gl_Position.y=-gl_Position.y;
}`;

const builders = {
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
	const layer = graph.passes.length;
	const flipRenderedY = kind === "prism-shake" || kind === "orbit-glow";
	if (flipRenderedY) graph.passes[layer - 1].vertex = topDownQuad;
	graph.stage(sourceOverStage({ layer, flipRenderedY }));
	return { graph, timing };
}
export async function openFlight({
	kind,
	...session
}: LayerSession & { kind: FlightKind }) {
	const { width, height, values, data } = session;
	const plan = flightGraph({
		kind,
		width,
		height,
		values,
		animation: data.animation,
		stages: materialStages(session),
	});
	const renderer = await openLayerSession({ ...session, ...plan });
	if (kind !== "smooth-flight") return renderer;
	return smoothFlightSession({ renderer, session });
}
