import { layerAnimation } from "./layer-animation.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import {
	openLayerSession,
	type LayerSession,
	imageIndex,
} from "./layer-session.js";
import { motionShutter } from "./layer-shutter.js";
import { directionPass } from "./layer-blur.js";
import { circularBokeh } from "./layer-circular-bokeh.js";
import { flightExposure } from "./layer-flight-exposure.js";
import { sourceOverStage } from "./source-composite.js";
import { screenParams } from "./seek-edge-pass.js";
import { materialStages } from "./seek-graph.js";
import { LAYER_BARS_PRESETS } from "./layer-bars-presets.js";
export type BarsKind = (typeof LAYER_BARS_PRESETS)[number]["kind"];
export function isBars(kind: string): kind is BarsKind {
	return LAYER_BARS_PRESETS.some((p) => p.kind === kind);
}
export function barControls({ values }: Pick<LayerSession, "values">) {
	const [speed, luminance = 0.5, blur = 0.5] = values;
	return {
		rate: speed === undefined ? 1 : speed * 1.5,
		light: luminance * 2,
		blur: blur * 2,
	};
}
export function openBars(session: LayerSession & { kind: BarsKind }) {
	const { width, height } = session;
	const graph = layerGraph(session);
	const { rate, light, blur } = barControls(session);
	const track = layerAnimation({ animation: session.data.animation });
	const [motion, direction, expose, ...materials] = materialStages(session);
	const amount = track({
		name: "LumiDirectionalBlurs_211-effect0#intensity#number",
	});
	const exposure = track({ name: "LumiExposure_212-effect0#exposure#number" });
	const sample = track({ name: "LumiBokehBlur_218-effect0#sample#number" });
	const opacity = track({
		name: "LumiAnimSeqLoadAndCrop_423-effect0#opacity#number",
	});
	const input = motionShutter({
		graph,
		screen: screenParams({ width, height }),
		track,
		id: 210,
		span: 0.5,
		bytes: motion,
	});
	const scale = track({ name: "LumiLayer_210-trs#p0_scale#vector", axis: 1 });
	const placed = graph.place({
		layer: input,
		edge: "mirror",
		pose: (f) => ({ scaleY: scale(f) / 100 }),
	});
	const swept = directionPass({
		graph,
		width,
		height,
		layer: placed,
		amount,
		angle: 90,
		bytes: direction,
	});
	const bright = flightExposure({
		graph,
		bytes: expose,
		layer: swept,
		exposure: (f) => exposure(f) * light,
	});
	const layer = circularBokeh({
		graph,
		width,
		height,
		layer: bright,
		materials,
		region: 1,
		strength: (f) => sample(f) * blur,
	});
	const mask = graph.place({
		layer: -1,
		edge: "tile",
		pose: (f: FrameTime) => ({ opacity: opacity(f) }),
	});
	const combined = graph.blend({ background: layer, foreground: mask });
	graph.stage(sourceOverStage({ layer: combined }));
	return openLayerSession({
		...session,
		graph,
		// The precomp holds its terminal pose through 20 s, then the graph returns the source.
		timing: { duration: Number.MAX_VALUE, initialSpeed: rate, activeUntil: 20 },
		images: (f) => [imageIndex({ time: f.time, span: 2, frames: 60, fps: 30 })],
	});
}
