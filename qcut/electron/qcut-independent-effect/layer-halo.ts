import { intensityPass } from "./layer-intensity.js";
import { layerAnimation } from "./layer-animation.js";
import { layerGraph } from "./layer-composition.js";
import { filmLut } from "./layer-film-lut.js";
import { flightExposure } from "./layer-flight-exposure.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import { LAYER_HALO_PRESETS } from "./layer-halo-presets.js";
export type HaloKind = (typeof LAYER_HALO_PRESETS)[number]["kind"];
export function isHalo(kind: string): kind is HaloKind {
	return LAYER_HALO_PRESETS.some((p) => p.kind === kind);
}
// The package sends transform sliders to uniforms absent from this crop shader.
export function haloLevels({ values }: Pick<LayerSession, "values">) {
	const [, , , size = 0.6, filter = 0.6, animation = 1] = values;
	return { scale: size * 1.5, filter, animation };
}
export function haloImages({ time }: { time: number }) {
	const index = Math.min(67, Math.floor(Math.fround(time) * 30));
	return [index, index];
}
export function openHalo(session: LayerSession & { kind: HaloKind }) {
	const graph = layerGraph(session);
	const [lut, saturation, exposure] = materialStages(session);
	const { scale, filter, animation } = haloLevels(session);
	const track = layerAnimation({ animation: session.data.animation });
	const getTime = track({
		name: "LumiAnimSeqLoadAndCrop_257-effect0#seqTime#number",
	});
	// Control properties arrive after the composition at time zero.
	const graded = filmLut({
		graph,
		bytes: lut,
		layer: 0,
		table: -1,
		amount: (f) => (f.seconds === 0 ? 0.5 : filter),
	});
	function strip({ light }: { light: boolean }) {
		return graph.place({
			layer: light ? -3 : -2,
			fit: "fill",
			edge: light ? "empty" : "mirror",
			pose: (f) => {
				if (f.seconds === 0) return {};
				return light ? { scale } : { opacity: animation };
			},
		});
	}
	const background = graph.blend({
		background: graded,
		foreground: strip({ light: false }),
	});
	const rays = intensityPass({
		graph,
		bytes: saturation,
		layer: strip({ light: true }),
		intensity: 1.8,
	});
	const combined = graph.blend({
		background,
		foreground: intensityPass({
			graph,
			bytes: saturation,
			layer: rays,
			intensity: 1.4,
		}),
		mode: "screen",
	});
	const lit = flightExposure({
		graph,
		bytes: exposure,
		layer: combined,
		exposure: track({ name: "LumiExposure_272-effect0#exposure#number" }),
	});
	graph.stage(sourceOverStage({ layer: lit }));
	return openLayerSession({
		...session,
		graph,
		images: (f) => haloImages({ time: getTime(f) }),
		timing: { duration: 2.266667 },
	});
}
