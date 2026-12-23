import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import { trackValue } from "./layer-keys.js";
import { pairedShaders, planeGeometry } from "./layer-vertex.js";
import { LAYER_MESH_PRESETS } from "./layer-mesh-presets.js";

export type MeshKind = (typeof LAYER_MESH_PRESETS)[number]["kind"];
export function isMeshLayer(kind: string): kind is MeshKind {
	return LAYER_MESH_PRESETS.some((p) => p.kind === kind);
}

const bend = [
	{ start: 0, end: 1.5, from: 0, to: -1, curve: [1, 3.9e-8, 0.9999, 1] },
	{
		start: 1.5,
		end: 2.983333,
		from: -1,
		to: 0,
		curve: [0.0001, 0, 0, 1.00000006],
	},
] as const;

export function sinkBend({
	time,
	distortion = 0.5,
}: {
	time: number;
	distortion?: number;
}) {
	return trackValue({ keys: bend, time }) * 2 * distortion;
}

// The Lua warp clock keeps the speed slider in double precision until it samples the bend.
export function sinkTiming({ speed }: { speed?: number }) {
	return {
		initialSpeed: speed === undefined ? 1 : 0.5 + 1.5 * speed,
		duration: 2.98333333333333,
	};
}

export function wavePhase({
	seconds,
	speed = 0.5,
}: {
	seconds: number;
	speed?: number;
}) {
	return -(
		(Math.round(seconds * 1e6) / 1e6) * 0.1 * 2 * Math.fround(speed) +
		50 / 256
	);
}

function neon({
	graph,
	session,
}: {
	graph: LayerGraph;
	session: LayerSession;
}) {
	const [edge, blur, merge, edgeVertex, blurVertex] = materialStages(session);
	const [color = 0, intensity, filter = 1] = session.values;
	const size = { width: 429, height: 762 };
	const step = { recScreenWidth: 0.00277778, recScreenHight: 0.00138889 };
	let input = graph.stage({
		...pairedShaders({ fragment: edge, vertex: edgeVertex }),
		...size,
		inputs: { inputImageTexture: 0 },
		uniforms: { ...step, edgeRange: 1.8, fackEdgeInt: 0.3 },
	});
	const shaders = pairedShaders({ fragment: blur, vertex: blurVertex });
	for (const radius of [2, 1]) {
		for (const horizontal of [true, false]) {
			input = graph.stage({
				...shaders,
				...size,
				inputs: { inputImageTexture: input },
				uniforms: {
					recScreenWidth: horizontal ? step.recScreenWidth : 0,
					recScreenHight: horizontal ? 0 : step.recScreenHight,
					blurRange: radius,
				},
			});
		}
	}
	graph.stage({
		source: fragment({ bytes: merge }),
		inputs: { baseTex: 0, edgeTex: input, filterTex: -1 },
		uniforms: {
			u_AlbedoColor1: [0.01176471, 0.53725493, 1, 1],
			u_AlbedoColor2: [0.41568631, 0, 0.98823529, 1],
			colOffset: color,
			how: filter,
			edgeInt: intensity === undefined ? 1.5 : intensity * 4,
			cutoff: 0.8,
			bloomInt: 4,
		},
	});
}

export function openMeshLayer({
	kind,
	...session
}: LayerSession & { kind: MeshKind }) {
	const {
		width,
		height,
		values: [speed, amount, distortion],
	} = session;
	const graph = layerGraph({ width, height });
	if (kind === "jvc-neon") {
		neon({ graph, session });
		return openLayerSession({ ...session, graph });
	}
	const [surface, vertex, plane] = materialStages(session);
	const u_ScreenParams = [width, height, 1 / width, 1 / height];
	if (kind === "sink-warp") {
		graph.stage({
			...pairedShaders({
				fragment: surface,
				vertex,
				mesh: true,
				replace: { u_bend: "qClock.x" },
			}),
			geometry: planeGeometry({ bytes: plane }),
			inputs: { u_inputTex: 0 },
			uniforms: {
				u_ScreenParams,
				u_axisVert: 0,
				u_axisFrag: 0,
				u_warpStyleFrag: 11,
				u_warpStyleVert: 11,
			},
			clock: ({ time }) => [sinkBend({ time, distortion: amount })],
		});
		return openLayerSession({
			...session,
			graph,
			timing: sinkTiming({ speed }),
		});
	}

	const strength = (distortion ?? 0.5) * 2;
	const angle = (22 * Math.PI) / 180;
	const wave = graph.stage({
		...pairedShaders({
			fragment: surface,
			vertex,
			replace: { u_phase: "qClock.x" },
		}),
		inputs: { u_inputTexture: 0 },
		uniforms: {
			u_ScreenParams,
			u_type: 8,
			u_amplitude: 5 * strength,
			u_wavelength: 1760 * strength,
			u_fixedType: 1,
			u_dir: [Math.cos(angle), Math.sin(angle)],
			u_aa: 2,
		},
		// Phase runs across cuts of the three-second light plate.
		clock: ({ seconds }) => [wavePhase({ seconds, speed })],
	});
	const light = graph.place({
		layer: -1,
		edge: "tile",
		fit: "fill",
		pose: { opacity: (amount ?? 0.5) * 2 },
	});
	const lit = graph.blend({
		background: wave,
		foreground: light,
		mode: "soft-light",
	});
	graph.blend({ background: 0, foreground: lit });
	return openLayerSession({ ...session, graph, timing: { speed } });
}
