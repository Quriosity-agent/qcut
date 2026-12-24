import { layerAnimation } from "./layer-animation.js";
import {
	layerGraph,
	layerShader,
	type FrameTime,
} from "./layer-composition.js";
import { projectionLayers } from "./layer-projection.js";
import { orbitTransform } from "./layer-orbit.js";
import { directionPass } from "./layer-blur.js";
import { softGlow } from "./layer-soft-glow.js";
import { flightExposure } from "./layer-flight-exposure.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { warpField } from "./layer-warp-field.js";
import { fragment, materialStages } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";
import { LAYER_HAZE_PRESETS } from "./layer-haze-presets.js";
export type HazeKind = (typeof LAYER_HAZE_PRESETS)[number]["kind"];
export function isHaze(kind: string): kind is HazeKind {
	return LAYER_HAZE_PRESETS.some((p) => p.kind === kind);
}
const echoes = [
	{ id: 98, start: 0.5, end: 0.9, scale: 1.8, x: 0, y: 0 },
	{ id: 101, start: 32 / 30, end: 1.3, scale: 1.69, x: -272, y: -24 },
	{ id: 103, start: 2.1, end: 76 / 30, scale: 1.8, x: -112, y: -128 },
	{ id: 196, start: 2.7, end: 2.9, scale: 1.69, x: 0, y: 0 },
];
export function hazePose({
	x,
	y,
	angle,
	aspect,
	dx = 0,
	dy = 0,
}: {
	x: number;
	y: number;
	angle: number;
	aspect: number;
	dx?: number;
	dy?: number;
}) {
	const [, , cosine, sine] = orbitTransform({ scale: 100, angle });
	return {
		angle,
		x: x + (dx / 600) * cosine - ((dy / 800) * sine) / aspect,
		y: y + (dx / 600) * aspect * sine + (dy / 800) * cosine,
	};
}
export function openHaze(session: LayerSession & { kind: HazeKind }) {
	const { width, height, data, values } = session;
	const [speed, light, distortion, color] = values;
	const intensity = light === undefined ? 1 : light * 1.5;
	const strength = distortion === undefined ? 1 : distortion * 1.5;
	const distance = distortion === undefined ? 1 : distortion * 2;
	const graph = layerGraph(session);
	const plan = { graph, width, height };
	const track = layerAnimation({ animation: data.animation });
	const stages = materialStages(session);
	const project = projectionLayers({ ...plan, bytes: stages[0] });
	const x = track({ name: "LumiLayer_119-trs#position#vector" }),
		y = track({ name: "LumiLayer_119-trs#position#vector", axis: 1 }),
		angle = track({ name: "LumiLayer_119-trs#rotation#number" });
	const parent = (f: FrameTime) => ({
		x: (x(f) / 600 - 1) * distance,
		y: (1 - y(f) / 800) * distance,
		angle: angle(f) * strength,
		aspect: width / height,
	});
	const base = project({
		layer: 0,
		mirror: true,
		pose: (f) => ({ ...parent(f), scaleX: 1 }),
	});
	const overlays = echoes.map(({ id, ...pose }) => ({
		...pose,
		opacity:
			id === 98
				? () => 83
				: track({ name: `LumiLayer_${id}-trs-blend#opacity#number` }),
	}));
	// Only one echo can be visible at a time in this composition.
	const layer = project({
		layer: 0,
		base,
		pose: (f) => {
			const active = overlays.find(
				({ start, end }) => f.time >= start && f.time < end
			);
			if (!active) return { scaleX: 1, opacity: 0 };
			return {
				...hazePose({ ...parent(f), dx: active.x, dy: active.y }),
				scaleX: active.scale,
				opacity: active.opacity(f) / 100,
			};
		},
	});
	const tint = (name: string) =>
		[0, 1, 2].map((axis) =>
			track({ name: `LumiTritone_208-effect0#${name}Color#color`, axis })
		);
	const mid = tint("middle"),
		white = tint("highlight");
	const adjusted = graph.stage({
		source: fragment({
			bytes: stages[1],
			replace: {
				u_middleColor: "vec4(qClock.xyz,1.)",
				u_highlightColor: "vec4(qExtra.xyz,1.)",
			},
		}),
		inputs: { u_InputTexture: layer },
		uniforms: {
			u_colorIns: color === undefined ? 0 : 1 - color,
			u_shadowColor: [0, 0, 0, 1],
			u_oriAlpha: 0,
		},
		clock: (f) => [...mid.map((v) => v(f)), 0, ...white.map((v) => v(f))],
	});
	const mix = track({ name: "LumiLayer_208-trs-blend#opacity#number" });
	const tinted = graph.stage({
		source: layerShader({
			body: "uniform sampler2D base,grade;void main(){pixel=mix(texture(base,vUv),texture(grade,vUv),qClock.x);}",
		}),
		inputs: { base: layer, grade: adjusted },
		uniforms: {},
		clock: (f) => [(mix(f) * intensity) / 100],
	});
	const low = track({ name: "LumiSoftGlow_133-effect0#thresholdLow#number" });
	const gain = track({ name: "LumiSoftGlow_133-effect0#exposure#number" });
	const glow = softGlow({
		...plan,
		materials: stages.slice(2, 6),
		layer: tinted,
		thresholdType: 1,
		smooth: 0.47,
		grayscale: 0.45,
		threshold: (f) =>
			1 + (low(f) - 1) * (light === undefined ? 1 : 0.5 + light * 0.7),
		exposure: (f) => gain(f) * intensity,
		quality: 0.5,
		amount: 92,
	});
	const exposed = flightExposure({
		graph,
		layer: glow,
		bytes: stages[6],
		exposure: track({ name: "LumiExposure_133-effect1#exposure#number" }),
	});
	const aberration = track({
		name: "LumiChromaticAberration_105-effect0#offsetX#number",
	});
	const fringe = graph.stage({
		source: fragment({ bytes: stages[7], replace: { u_offsetX: "qClock.x" } }),
		inputs: { u_inputTexture: exposed },
		uniforms: { u_offsetY: 0 },
		clock: (f) => [aberration(f) / 5],
	});
	const streak = directionPass({
		...plan,
		layer: fringe,
		bytes: stages[8],
		amount: track({
			name: "LumiDirectionalBlurs_106-effect0#intensity#number",
		}),
		angle: 90,
	});
	const size = track({
		name: "TurbulenceDisplacement_206-effect0#size#number",
	});
	const evolution = track({
		name: "TurbulenceDisplacement_206-effect0#evolution#number",
	});
	warpField({
		...plan,
		layer: streak,
		stages: stages.slice(9),
		strength: (f) => size(f) * strength,
		scale: () => 5.94,
		tile: 0,
		fix: 1,
		evolution: (f) => evolution(f) / 90,
	});
	compositeLastLayer({ graph });
	return openLayerSession({
		...session,
		graph,
		timing: { initialSpeed: speed === undefined ? 1 : 0.1 + 1.9 * speed },
	});
}
