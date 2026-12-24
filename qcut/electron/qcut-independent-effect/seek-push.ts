import { layerChannels } from "./layer-animation.js";
import {
	list,
	numbers,
	readAnimationLiteral,
	table,
} from "./animation-literal.js";
import { readCurveSet } from "./animation-curves.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment, materialStages } from "./seek-graph.js";
import { roundLattice, turbulenceUniforms } from "./seek-turbulence.js";
import { compositeLastLayer } from "./source-composite.js";
import { SEEK_PUSH_PRESETS } from "./seek-push-presets.js";
export type PushKind = (typeof SEEK_PUSH_PRESETS)[number]["kind"];
export function isPush(kind: string): kind is PushKind {
	return SEEK_PUSH_PRESETS.some((p) => p.kind === kind);
}
export function pushClock({
	width,
	height,
	animation,
	values,
}: {
	width: number;
	height: number;
	animation?: Buffer | null;
	values: LayerSession["values"];
}) {
	if (!animation) throw new Error("Missing local push tracks.");
	const [
		speed = 0.333333333,
		power = 0.6,
		light = 0.6,
		fringe = 0.4,
		shape = 0.3,
		horizontal = 0.5,
		vertical = 0.5,
	] = values;
	const text = animation.toString("utf8");
	const tracks = table(readAnimationLiteral({ text, name: "AEx" }));
	const name = "ADBE_Position_0_0";
	const keys = list(tracks[name]);
	if (keys.length !== 5) throw new Error("Invalid local push path.");
	const dx = (horizontal - 0.5) * 200,
		dy = (0.5 - vertical) * 200;
	// Both handles adjacent to each of the three interior stops move with the stop.
	for (const [j, key] of keys.entries()) {
		const points = list(list(key)[2]);
		if (points.length !== 4) throw new Error("Invalid camera handles.");
		for (const [index, point] of points.entries()) {
			const v = numbers(point);
			if (v.length !== 3) throw new Error("Invalid camera point.");
			const stop = j + (index % 2);
			if (stop < 2 || stop > 4) continue;
			v[0] += dx;
			v[1] += dy;
		}
	}
	const track = layerChannels({ tracks });
	const x = track({ name }),
		y = track({ name, axis: 1 }),
		zoom = track({ name: "ADBE_Scale_0_0" });
	const [red, blue, exposure, noise, evolution] = readCurveSet({
		text,
		name: "AE",
		tracks: [
			"ADBE IE-2528058df9f12b8e1d3123e-0002_3",
			"ADBE IE-2528058df9f12b8e1d3123e-0003_4",
			"ADBE IE-5a1ff1b7caffac514aaba44-0001_2",
			"ADBE IE-92959d1fb849aa97f8ff858-0001_2",
			"ADBE IE-92959d1fb849aa97f8ff858-0004_5",
		],
	});
	const edge = Math.min(width, height);
	const view = [(1080 * width) / edge, (1080 * height) / edge];
	const phase = ({ seconds }: Pick<FrameTime, "seconds">) =>
		((Math.round(seconds * 1e6) / 1e6) * (0.5 + 1.5 * speed)) % 3;
	const strength = power / 0.6;
	function matrices(f: Pick<FrameTime, "seconds">) {
		const start = phase(f),
			data = new Float32Array(49 * 9);
		for (let i = 0; i <= 48; i++) {
			const t = { time: Math.min(75, start * 25 + i / 24) };
			const scale = 1 / (1 + (zoom(t) / 100 - 1) * strength);
			const k = 9 * i;
			data[k] = scale;
			data[k + 4] = scale;
			data[k + 8] = 1;
			data[k + 6] = view[0] * (1 - scale) * 0.5 - (x(t) - 50) * strength;
			data[k + 7] = view[1] * (1 - scale) * 0.5 + (y(t) - 50) * strength;
		}
		return data;
	}
	function tone(f: Pick<FrameTime, "seconds">) {
		const t = { seconds: phase(f) };
		const offset = (value: number) =>
			Math.max(-0.2, Math.min(0.2, (value / 100 - 0.5) * fringe));
		return [
			offset(red(t)[0]),
			offset(blue(t)[0]),
			(exposure(t)[0] * light) / 0.6,
			((1 + noise(t)[0] / 100) * shape) / 0.3 - 1,
			Math.abs(evolution(t)[0]) / 36,
		];
	}
	return { matrices, view, tone };
}
export function openPush(session: LayerSession & { kind: PushKind }) {
	const graph = layerGraph(session),
		[camera, edge, light, warp] = materialStages(session);
	const { view, matrices, tone } = pushClock({
		...session,
		animation: session.data.animation,
	});
	let state: { frame: FrameTime; values: number[] } | undefined;
	function clock(frame: FrameTime) {
		if (state?.frame !== frame) state = { frame, values: tone(frame) };
		return state.values;
	}
	const frame = graph.stage({
		source: fragment({ bytes: camera }),
		inputs: { u_sprite: 0 },
		uniforms: { u_sprite_size: view, u_screen_size: view },
		samples: [{ name: "u_matrices", width: 3, count: 147, sample: matrices }],
	});
	const fringe = graph.stage({
		source: fragment({
			bytes: edge,
			replace: { offset_x: "qClock.x", offset_y: "qClock.y" },
		}),
		inputs: { inputImageTexture: frame },
		uniforms: {},
		clock,
	});
	const lit = graph.stage({
		source: fragment({ bytes: light, replace: { u_Intensity: "qClock.z" } }),
		inputs: { u_InputTex: fringe },
		uniforms: {
			u_Alpha: 1,
			u_Offset: 0,
			u_GrayscaleCorrect: 1,
			use_linear_light: 0,
		},
		clock,
	});
	graph.stage({
		source: roundLattice({
			source: fragment({
				bytes: warp,
				replace: { u_Contrast: "qClock.w", u_Evolution: "qExtra.x" },
			}),
		}),
		inputs: { inputImageTexture: lit },
		uniforms: {
			u_ScreenParams: screenParams(session),
			...turbulenceUniforms({ scale: 10, tile: 2 }),
			picture_scale: 0,
		},
		clock,
	});
	compositeLastLayer({ graph });
	return openLayerSession({ ...session, graph });
}
