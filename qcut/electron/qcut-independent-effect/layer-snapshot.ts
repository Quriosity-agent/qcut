import { LAYER_SNAPSHOT_PRESETS } from "./layer-snapshot-presets.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { blurPair, screenParams, sobelSource } from "./seek-edge-pass.js";
import { sourceOverStage } from "./source-composite.js";
import { fragment, materialStages } from "./seek-graph.js";
import { snapshotTrack, snapshotWindow } from "./layer-snapshot-tracks.js";

export type SnapshotKind = (typeof LAYER_SNAPSHOT_PRESETS)[number]["kind"];
export function isSnapshot(kind: string): kind is SnapshotKind {
	return LAYER_SNAPSHOT_PRESETS.some((p) => p.kind === kind);
}
export function snapshotSource({ bytes }: { bytes: Buffer }) {
	const replace: Record<string, string> = {};
	for (let i = 0; i < 3; i++) {
		const slot = i + 1;
		replace["u_OuterFlimsParams_" + slot] = "qCards[" + i * 3 + "]";
		replace["u_InnerFrameParams_" + slot] = "qCards[" + (i * 3 + 1) + "]";
		replace["u_InnerMatParams_" + slot] = "qCards[" + (i * 3 + 2) + "]";
		replace["u_ExposureIntensity" + slot] = "qCards[9][" + i + "]";
		replace["u_Alpha" + slot] = "qCards[10][" + i + "]";
	}
	const grab = /texture2D\(u_GrabFrameTex,\s*/g;
	const shader = fragment({ bytes, replace });
	if (shader.match(grab)?.length !== 3 || !shader.includes("void main()"))
		throw new Error("Invalid snapshot material.");
	const body = shader.replaceAll(grab, "heldAt(").replace(
		"void main()",
		`
vec4 heldAt(vec2 uv){return qClock.x*texture(u_GrabFrameTex,uv);}
void main()`
	);
	return body.replace(
		"out vec4 pixel;",
		"out vec4 pixel;\nuniform vec4 qCards[11];"
	);
}
const fade = ({ seconds, duration }: FrameTime) =>
	Math.min(1, Math.max(0, (Math.max(3, duration) - seconds) / 0.3));
export function createSnapshotClock() {
	// Restarting the source primes every decoder. A composition wrap can keep a warm decoder.
	const windows = [
		{ start: 28, span: 7 },
		{ start: 63, span: 7 },
		{ start: 57, span: 20 },
	].map((window) => ({ ...window, previous: -1, delay: 1 }));
	return ({ time, seconds }: FrameTime) => {
		const tick = time * 30;
		return windows.map((window) => {
			if (seconds === 0) {
				window.previous = -1;
				window.delay = 1;
			}
			const offset = tick - window.start;
			if (offset < 0 || offset >= window.span) return 0;
			const target = Math.floor(offset);
			if (target < window.previous) window.delay = Number(target !== 0);
			window.previous = target;
			return Math.max(0, target - window.delay);
		});
	};
}
export function snapshotGraph({
	width,
	height,
	animation,
	stages: [lut, stack, flash, pair, edge, blur],
	values: [, color, intensity = 1, filter = 1, back = 1],
}: {
	width: number;
	height: number;
	stages: readonly Buffer[];
	values: readonly (number | undefined)[];
	animation?: Buffer | null;
}) {
	const graph = layerGraph({ width, height });
	const u_ScreenParams = screenParams({ width, height });
	const lutShader = fragment({ bytes: lut, replace: { u_Alpha: "qClock.x" } });
	const grade = graph.stage({
		source: lutShader,
		inputs: { u_InputTex: 0, u_FilterTex: -1 },
		uniforms: {},
		clock: (f) => [filter * fade(f)],
	});
	const shadow = [0.011, 163, 0.44, 1 / 30];
	let captured = false;
	const stackLayer = graph.stage({
		source: snapshotSource({ bytes: stack }),
		inputs: { u_InputTex: grade, u_BorderTex2: -3, u_BorderTex32: -4 },
		history: { u_GrabFrameTex: { cache: 0, age: 1 } },
		samples: [
			{
				name: "qCards",
				width: 4,
				count: 11,
				sample: snapshotTrack({ width, height, animation }),
			},
		],
		uniforms: {
			u_ScreenParams,
			u_TexRatio2: [700, 700],
			u_TexRatio32: [822, 1000],
			u_ShadowParams_1: shadow,
			u_ShadowParams_2: shadow,
			u_ShadowParams_3: shadow,
		},
		clock: (frame) => {
			const write = snapshotWindow(frame) === 0;
			captured ||= write;
			return [Number(captured), 0, Number(write), 1];
		},
	});
	const vivid = graph.stage({
		source: lutShader,
		inputs: { u_InputTex: stackLayer, u_FilterTex: -2 },
		uniforms: {},
		clock: ({ time }) => [
			time > 58 / 30 && time < 62 / 30 ? (color ?? 0.5) : 0,
		],
	});
	const flare = graph.stage({
		source: fragment({ bytes: flash, replace: { u_Alpha: "qClock.x" } }),
		inputs: { u_InputTex: vivid, _MainTex: -5 },
		uniforms: { u_ScreenParams, u_VideoRatio: [720, 1280], u_BlendMode: 1 },
		clock: ({ time }) => [time >= 28 / 30 && time < 35 / 30 ? back : 0],
	});
	const layer = graph.stage({
		source: fragment({
			bytes: pair,
			replace: { u_Alpha_1: "qClock.x", u_Alpha_2: "qClock.y" },
		}),
		inputs: { u_InputTex: flare, _MainTex_1: -6, _MainTex_2: -7 },
		uniforms: {
			u_ScreenParams,
			u_VideoRatio: [720, 1280],
			u_BlendMode_1: 0,
			u_BlendMode_2: 1,
		},
		clock: ({ time }) => [
			time >= 63 / 30 && time < 70 / 30 ? (color ?? 1) : 0,
			time >= 57 / 30 && time < 77 / 30 ? back : 0,
		],
	});
	const red = graph.stage({
		source: sobelSource({ bytes: edge }).replace(
			"uniform float brightness;",
			"#define brightness (qClock.x)\n"
		),
		inputs: { inputImageTexture: layer },
		uniforms: {
			u_ScreenParams,
			grayColor: 0,
			upperLimit: 0.99,
			lowerLimit: 0.44,
			u_FillColor: [0.49, 0.091, 0.091],
		},
		clock: (f) => [intensity * 0.99 * fade(f)],
	});
	const output = blurPair({
		graph,
		width,
		height,
		input: red,
		blur,
		scale: 1,
		count: 14,
		screenOver: layer,
	});
	graph.stage(sourceOverStage({ layer: output }));
	return graph;
}
export function openSnapshot(session: LayerSession & { kind: SnapshotKind }) {
	const graph = snapshotGraph({
		...session,
		animation: session.data.animation,
		stages: materialStages(session),
	});
	return openLayerSession({
		...session,
		graph,
		captureLayer: 1,
		video: createSnapshotClock(),
		premultiply: "*",
		timing: { speed: session.values[0] },
	});
}
