import { layerAnimation } from "./layer-animation.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { layerLayout } from "./layer-layout.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import { LAYER_PORTAL_PRESETS } from "./layer-portal-presets.js";
import { sourceOverStage } from "./source-composite.js";
export type PortalKind = (typeof LAYER_PORTAL_PRESETS)[number]["kind"];
export function isPortal(kind: string): kind is PortalKind {
	return LAYER_PORTAL_PRESETS.some((p) => p.kind === kind);
}
interface Plan {
	graph: LayerGraph;
	session: LayerSession;
}
function recordVortex({ graph, session }: Plan) {
	const { width, height, data } = session;
	const [lens, prism] = materialStages(session);
	const layout = layerLayout({
		animation: data.animation,
		width,
		height,
		graph,
	});
	const channel = layerAnimation(data);
	const screen = [width, height, 1 + 1 / width, 1 + 1 / height];
	function focus({ id, layer }: { id: number; layer: number }) {
		const radius = channel({
			name: "LumiCCLens_" + id + "-effect0#radius#number",
		});
		const convergence = channel({
			name: "LumiCCLens_" + id + "-effect0#convergence#number",
		});
		return graph.stage({
			source: fragment({
				bytes: lens,
				replace: { u_Radius: "qClock.x", u_Convergence: "qClock.y" },
			}),
			inputs: { u_InputTex: layer },
			uniforms: { u_Center: [0.5, 0.5], u_ScreenParams: screen },
			clock: (f) => [radius(f), convergence(f)],
		});
	}
	const transform = channel({
		name: "LumiBCC_Prism_373-effect1#globalTransform#number",
	});
	const angle = channel({
		name: "LumiBCC_Prism_373-effect1#angleStart#number",
	});
	const smooth = channel({
		name: "LumiBCC_Prism_373-effect1#smoothness#number",
	});
	const input = focus({ id: 373, layer: 0 });
	const background = graph.stage({
		source: fragment({
			bytes: prism,
			replace: {
				u_globalTransform: "qClock.x",
				u_angleStart: "qClock.y",
				u_smoothness: "qClock.z",
			},
		}),
		inputs: { u_inputTexture: input },
		uniforms: {
			u_ScreenParams: [width, height, 1 / width, 1 / height],
			u_center: [0.5, 0.5],
			u_scaleStart: 1.02,
			u_scaleEnd: 0.98,

			u_angleEnd: 0,
			u_offsetStart: [0.5, 0.5],
			u_offsetEnd: [0.5, 0.5],
			u_weight: 1,
			u_fallOff: 0,

			u_colorStart: [1, 0, 0],
			u_colorMid: [0, 1, 0],
			u_colorEnd: [0, 0, 1],
		},

		clock: (f) => [transform(f) * 0.01, (angle(f) * Math.PI) / 180, smooth(f)],
	});
	const matte = layout.place({ id: 961, layer: -1 });
	const plane = layout.place({ id: 759, layer: -2 });
	const foreground = focus({ id: 66, layer: plane });
	graph.blend({
		background,
		foreground,
		mask: { layer: matte, mode: "luma-inverted" },
	});
}

export function faultMapInputs({
	textures,
}: {
	textures: readonly { name: string }[];
}) {
	// Stills precede the displacement video. A neutral byte of 128 is not exactly 0.5.
	const index = textures.findIndex(({ name }) => name === "mask.png");
	return {
		video: -(textures.length + 1),
		vertical: index < 0 ? 0 : -(index + 1),
	};
}

export function placeFaultMap({
	graph,
	layout,
	video,
}: {
	graph: LayerGraph;
	layout: ReturnType<typeof layerLayout>;
	video: number;
}) {
	const { fit, edge, pose } = layout.placement({ id: 209 });
	// A one-byte map difference can move the source by several pixels.
	return graph.place({
		layer: video,
		fit,
		pose,
		edge: edge === "tile" ? "rounded-tile" : edge,
	});
}

function staticFault({ graph, session }: Plan) {
	const { width, height, data, values } = session;
	const { amount, offset, opacity, grainLevel } = faultControls({ values });
	const [map, chroma, grain] = materialStages(session);
	const screen = [width, height, 1 + 1 / width, 1 + 1 / height];
	const layout = layerLayout({
		animation: data.animation,
		width,
		height,
		graph,
	});
	const { video, vertical } = faultMapInputs(session.profile);
	const mask = placeFaultMap({ graph, layout, video });
	const horizontal = layerAnimation(data)({
		name: "LumiDisplacementMap_687-effect0#horizontalIntensity#number",
	});
	const warp = graph.stage({
		source: fragment({
			bytes: map,
			replace: { u_horizontalIntensity: "qClock.x" },
		}),
		inputs: {
			u_InputTexture: 0,
			u_horizontalImage: mask,
			u_verticalImage: vertical,
		},
		uniforms: {
			u_ScreenParams: screen,
			u_edgeType: 1,
			u_horizontalFlag: 1,
			u_verticalFlag: Number(vertical !== 0),
			u_horizontalType: 0,
			u_verticalType: 0,
			u_verticalIntensity: 0.05,
		},
		clock: (f) => [horizontal(f) * amount],
	});
	const split = graph.stage({
		source: fragment({ bytes: chroma }),
		inputs: { u_inputTexture: warp },
		uniforms: { u_offsetX: offset, u_offsetY: 0 },
	});
	// This 1280-square grid has its anchor 640 design pixels below the top edge.
	const layer = graph.place({
		layer: -1,
		pose: { scaleY: 1280 / 720, y: 1 - 640 / 720, opacity },
		over: { background: split },
	});
	graph.stage({
		source: fragment({ bytes: grain, replace: { u_seed: "qClock.x" } }),
		inputs: { u_InputTexture: layer },
		uniforms: {
			u_ScreenParams: screen,
			factor1: [1, 1, 1],
			u_scale: 0.3,
			u_scaleR: 0.2,
			u_scaleG: 0.2,
			u_scaleB: 0.2,
			u_monochrome: 0,
			u_Brightness: 0,
			u_Contrast: 1,
			u_combine: 4,
			u_Saturation: 0.5,
			u_onlyNoise: 0,
			u_intensity: grainLevel,
			u_intensityR: 1,
			u_intensityG: 1,
			u_intensityB: 1,
		},
		clock: (f) => [Math.round(f.seconds * 1e6) / 1e7],
	});
}
export function faultControls({
	values: [, noise, intensity, chromatic, texture],
}: Pick<LayerSession, "values">) {
	return {
		amount: intensity === undefined ? 1 : 5 * intensity - 1,
		offset: 0.02 * (chromatic === undefined ? 1 : 10 * chromatic - 5),
		opacity: texture ?? 1,
		grainLevel: noise === undefined ? 0.1 : noise * 0.4,
	};
}

export function portalTiming({
	kind,
	clips = [],
	speed,
}: {
	kind: PortalKind;
	clips?: LayerSession["profile"]["clips"];
	speed?: number;
}) {
	if (kind === "static-fault") {
		if (clips.length !== 1) throw new Error("Missing displacement movie.");
		return {
			clips: clips.map((clip) => ({ ...clip, keyDuration: 2 })),
			// Keep the authored decimal times. Rounding to thirds selects the next loop at 82 s.
			timing: {
				speed,
				duration: 1.96666666666667,
				loopStart: 0.33333333333333,
			},
		};
	}
	if (clips.length !== 2) throw new Error("Missing record or matte movie.");
	const [matte, record] = clips;
	// The package clock spans the complete container, including the tail of its audio track.
	const containerSeconds = 96256 / 48000;
	return {
		clips: [matte, { ...record, fps: record.frames / containerSeconds }],
		timing: { speed, duration: 3 },
	};
}
export function openPortal({
	kind,
	...session
}: LayerSession & { kind: PortalKind }) {
	const {
		width,
		height,
		profile,
		values: [speed],
	} = session;
	const graph = layerGraph({ width, height });
	const { clips, timing } = portalTiming({ kind, clips: profile.clips, speed });
	if (kind === "record-vortex") recordVortex({ graph, session });
	else staticFault({ graph, session });
	graph.stage(sourceOverStage({ layer: graph.passes.length }));
	return openLayerSession({
		...session,
		graph,
		clips,
		timing,
		premultiply: kind === "static-fault" ? "grid.png" : undefined,
	});
}
