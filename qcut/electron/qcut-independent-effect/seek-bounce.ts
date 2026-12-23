import { sourceOverStage } from "./source-composite.js";
import { numbers, readAnimationLiteral, table } from "./animation-literal.js";
import { readCurveSet } from "./animation-curves.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import { pairedShaders } from "./layer-vertex.js";
import { SEEK_BOUNCE_PRESETS } from "./seek-bounce-presets.js";

export type BounceKind = (typeof SEEK_BOUNCE_PRESETS)[number]["kind"];
export function isBounce(kind: string): kind is BounceKind {
	return SEEK_BOUNCE_PRESETS.some((p) => p.kind === kind);
}

const tracks = [
	"Position",
	"Rotate Z",
	"Scale",
	"Exposure2-0003",
	"Radial Blur-0001",
].map((k) => "ADBE " + k);
function jump({
	graph,
	session,
	text,
}: {
	graph: LayerGraph;
	session: LayerSession;
	text: string;
}) {
	const {
		width,
		height,
		values: [speed = 1 / 3, strength = 0.3, light = 0.5, blur = 0.5],
	} = session;
	const [motion, radial, vertex] = materialStages(session);
	const unit = 720 / Math.min(width, height);
	const size = [width * unit, height * unit];
	const min = readCurveSet({ text, name: "AEMin", tracks });
	const max = readCurveSet({ text, name: "AEMax", tracks });
	function sample({ seconds, index }: { seconds: number; index: number }) {
		const at = {
			seconds:
				((Math.round(seconds * 1e6) / 1e6) * (0.5 + 0.5 * speed)) % (11 / 30),
		};
		const a = min[index](at),
			b = max[index](at);
		return a.map((v, i) => v + (b[i] - v) * strength);
	}
	let input = graph.stage({
		...pairedShaders({
			fragment: motion,
			vertex,
			replace: {
				u_position: "qClock.xy",
				u_angle: "qClock.z",
				u_scale: "qClock.w",
				u_exposure: "qExtra.x",
			},
		}),
		inputs: { u_base: 0 },
		uniforms: { u_screen_size: size },
		clock: ({ seconds }) => {
			const [x, y] = sample({ seconds, index: 0 });
			return [
				x / 720,
				(0.5 - y / 1280) * (width / height) + 0.5,
				-sample({ seconds, index: 1 })[0],
				sample({ seconds, index: 2 })[0] * 0.01,
				sample({ seconds, index: 3 })[0] * light,
			];
		},
	});
	const source = fragment({ bytes: radial, replace: { u_step: "qClock.x" } });
	for (const multiplier of [0.5, 0.25, 0.125, 0.0625]) {
		input = graph.stage({
			source,
			inputs: { u_src: input },
			uniforms: {
				u_screen_size: size,
				u_center: size.map((v) => v * 0.5),
				u_spos: 2,
				u_sneg: 0,
				u_fade0: 0,
				u_fade1: 0.2,
			},
			clock: ({ seconds }) => [
				sample({ seconds, index: 4 })[0] * blur * multiplier,
			],
		});
	}
}
function amount({ value }: { value: number }) {
	if (!value) return 0;
	return value < 1 / 3 ? 0.5 + 1.5 * value : 3 * value;
}

export function shakeTime({
	seconds,
	speed = 1 / 3,
	frameRate,
	segments,
}: {
	seconds: number;
	speed?: number;
	frameRate: number;
	segments: number;
}) {
	const rate = amount({ value: speed }) / 5.43;
	const time = Math.round(seconds * 1e6) / 1e6;
	const phase = (time * rate) % 1;
	if (phase * segments + 1 <= segments || !frameRate) return time;
	// The last segment has no right-hand point. Reconstruct the held sample on random access.
	const boundary = (Math.floor(time * rate) + 1 - 1 / segments) / rate;
	const end = Math.floor(boundary * frameRate);
	const sample = Math.round((end / frameRate) * 1e6) / 1e6;
	return sample <= boundary
		? sample
		: Math.round(((end - 1) / frameRate) * 1e6) / 1e6;
}
function rebound({
	graph,
	session,
	text,
}: {
	graph: LayerGraph;
	session: LayerSession;
	text: string;
}) {
	const {
		width,
		height,
		frameRate,
		values: [speed = 1 / 3, strength = 1 / 3, drop = 1 / 3],
	} = session;
	const [motion, blur, vertex, blurVertex] = materialStages(session);
	const path = table(readAnimationLiteral({ text, name: "M" }));
	const x = numbers(path.x),
		y = numbers(path.y);
	if (x.length < 3 || x.length !== y.length || path.n !== x.length - 1)
		throw new Error("Invalid rebound path.");
	const segments = path.n;
	const unit = Math.min(width, height);
	const ox = width * 0.5 + (height * 0.5) / Math.tan(Math.PI / 18);
	const oy = height * 0.5;
	const factor = unit * amount({ value: strength });
	const travel = drop < 1 / 3 ? 2 - 3 * drop : 1 - 0.75 * (drop - 1 / 3);
	const timing = ({ seconds }: { seconds: number }) => {
		const elapsed = shakeTime({ seconds, speed, frameRate, segments });
		const t = drop === 0 ? 1 : Math.min(1, (elapsed / 0.7) * travel);
		const radius = (1 - t) ** 2;
		const u = 1 - radius;
		const angle =
			u === 1
				? 0
				: 15 * 2 ** (-10 * u) * Math.sin(((u * 10 - 0.75) * 2 * Math.PI) / 3);
		return { elapsed, radius, angle };
	};
	let input = graph.stage({
		...pairedShaders({
			fragment: motion,
			vertex,
			replace: { u_position: "qClock.xy", u_angle: "qClock.z" },
		}),
		inputs: { u_src: 0 },
		uniforms: {
			u_scale: 1,
			u_screen_size: [width, height],
			u_anchor: [ox / width, oy / height],
		},
		clock: (frame) => {
			const { elapsed, angle } = timing(frame);
			const pos = Math.min(
				segments,
				1 + (((elapsed / 5.43) * amount({ value: speed })) % 1) * segments
			);
			const index = Math.floor(pos);
			const offset = ({ axis }: { axis: number[] }) => {
				const left = axis[index];
				const next = axis[Math.min(index + 1, segments)];
				return (left + (next - left) * (pos - index) - axis[0]) * factor;
			};
			return [ox + offset({ axis: x }), oy + offset({ axis: y }), angle];
		},
	});
	const shaders = pairedShaders({
		fragment: blur,
		vertex: blurVertex,
		replace: { u_intensity: "qClock.x", u_direction: "qClock.y" },
	});
	for (const [index, multiplier] of [10, 5, 2.5, 1].entries()) {
		input = graph.stage({
			...shaders,
			inputs: { u_src: input },
			uniforms: { u_step_x: unit / 720 / width, u_step_y: unit / 720 / height },
			...(index % 2 === 0 ? { width: 720, height: 959 } : {}),
			clock: (frame) => {
				const { radius, angle } = timing(frame);
				return [radius * multiplier, angle / 180 + (index === 3 ? 1 : 0.5)];
			},
		});
	}
}
export function openBounce({
	kind,
	...session
}: LayerSession & { kind: BounceKind }) {
	const graph = layerGraph(session);
	const text = session.data.animation?.toString("utf8");
	if (!text) throw new Error("Missing animation tracks.");
	if (kind === "rebound-shake") {
		rebound({ graph, session, text });
		graph.stage(sourceOverStage({ layer: graph.passes.length }));
	} else jump({ graph, session, text });
	return openLayerSession({ ...session, graph });
}
