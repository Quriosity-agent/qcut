import { projectionLayers } from "./layer-projection.js";
import { bendSurface } from "./layer-bend-surface.js";
import { pairedShaders } from "./layer-vertex.js";
import { sourceOverStage, topDownQuad } from "./source-composite.js";
import { layerGraph } from "./layer-composition.js";
import { layerAnimation } from "./layer-animation.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { filmLut } from "./layer-film-lut.js";
import { flightExposure } from "./layer-flight-exposure.js";
import { fragment, materialStages } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";
import { LAYER_BENT_PRESETS } from "./layer-bent-presets.js";

export type BentKind = (typeof LAYER_BENT_PRESETS)[number]["kind"];
export function isBent(kind: string): kind is BentKind {
	return LAYER_BENT_PRESETS.some((p) => p.kind === kind);
}
export function bentControls({ values }: Pick<LayerSession, "values">) {
	const [
		speed,
		distortion = 1 / 3,
		animation = 0.2,
		texture = 0.2,
		intensity = 0.2,
		filter = 1 / 1.43,
		range = 0.25,
	] = values;
	return {
		speed,
		shift: 0.36 * distortion,
		shade: 0.5 * animation,
		lines: 5 * texture,
		shadow: 0.15 * intensity,
		grade: 1.001 * filter,
		amplitude: 1.8 * range,
	};
}
export function openBent(session: LayerSession & { kind: BentKind }) {
	const { width, height } = session;
	const unit = 720 / Math.min(width, height);
	const screen = screenParams({ width, height });
	const graph = layerGraph(session);
	const [crop, wave, map, bend, lut, light, place, vertex, plane, waveVertex] =
		materialStages(session);
	const track = layerAnimation({ animation: session.data.animation });
	const position = "LumiLayer_1407-trs#position#vector";
	const x = track({ name: position }),
		y = track({ name: position, axis: 1 });
	const opacity = track({ name: "LumiLayer_1402-trs-blend#opacity#number" });
	const controls = bentControls(session);
	function video({ layer, opacity }: { layer: number; opacity: number }) {
		return graph.stage({
			source: fragment({ bytes: crop }),
			vertex: topDownQuad,
			inputs: { u_seqTexture: layer },
			uniforms: {
				u_convertAlpha: 0,
				u_scale: [1, 1],
				u_seqTexSize: layer === -4 ? [540, 960] : [360, 640],
				u_ScreenParams: screen,
				u_cropType: 0,
				u_edgeType: 0,
				u_opacity: opacity,
			},
		});
	}
	const field = video({ layer: -4, opacity: 1 });
	// The wave phase tracks absolute clip time while the position follows the speed control.
	const ripple = graph.stage({
		...pairedShaders({
			fragment: wave,
			vertex: waveVertex,
			replace: { u_phase: "qClock.x" },
		}),
		inputs: { u_inputTexture: 0 },
		uniforms: {
			u_wavelength: 300,
			u_type: 0,
			u_amplitude: controls.amplitude,
			u_screenSize: [width * unit, height * unit],
			u_fixedType: 0,
			u_dir: [Math.cos(Math.PI / 2), 1],
			u_aa: 0,
		},
		clock: (f) => [-Math.round(f.seconds * 1e6) / 1e6],
	});
	const project = projectionLayers({ graph, width, height, bytes: place });
	let image = project({
		layer: ripple,
		mirror: true,
		pose: (f) => ({ x: (x(f) - 540) / 540, y: (960 - y(f)) / 960, scaleX: 1 }),
	});
	for (const clip of [
		{ layer: -5, opacity: controls.shade },
		{ layer: -6, opacity: controls.shadow },
	]) {
		image = graph.blend({
			background: image,
			foreground: video(clip),
			mode: "multiply",
		});
	}
	const lines = project({
		layer: -1,
		base: image,
		blendMode: 4,
		pose: (f) => ({ scaleX: 1, opacity: (opacity(f) * controls.lines) / 100 }),
	});
	const displace = graph.stage({
		source: fragment({ bytes: map }),
		inputs: {
			u_horizontalImage: field,
			u_verticalImage: -2,
			u_InputTexture: lines,
		},
		uniforms: {
			u_horizontalFlag: 1,
			u_verticalFlag: 1,
			u_horizontalType: 0,
			u_verticalType: 0,
			u_horizontalIntensity: controls.shift,
			u_verticalIntensity: 0,
			u_edgeType: 0,
			u_ScreenParams: screen,
		},
	});
	const curved = bendSurface({
		graph,
		screen,
		layer: displace,
		fragment: bend,
		vertex,
		plane,
		axis: 0,
		style: 12,
		amount: 0.05,
	});
	const graded = filmLut({
		graph,
		bytes: lut,
		layer: curved,
		table: -3,
		amount: controls.grade,
	});
	const lit = flightExposure({
		graph,
		bytes: light,
		layer: graded,
		exposure: track({ name: "LumiExposure_1401-effect3#exposure#number" }),
	});
	graph.stage(sourceOverStage({ layer: lit }));
	return openLayerSession({
		...session,
		graph,
		timing: { speed: controls.speed },
		premultiply: { name: "line_DJ.png", rounding: "byte" },
	});
}
