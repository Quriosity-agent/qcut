import { sequenceFrameIndex } from "./sequence.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { animated } from "./seek-imaging-stages.js";
import { fragment, materialStages } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { SEEK_FLASH_MOTION_PRESETS } from "./seek-flash-motion-presets.js";
export type FlashMotionKind =
	(typeof SEEK_FLASH_MOTION_PRESETS)[number]["kind"];
export function isFlashMotion(kind: string): kind is FlashMotionKind {
	return SEEK_FLASH_MOTION_PRESETS.some((p) => p.kind === kind);
}
export function tremorStrip({
	seconds,
	speed,
}: {
	seconds: number;
	speed?: number;
}) {
	const scale = speed === undefined ? 1 : speed < 0.01 ? 0 : 0.5 + 1.5 * speed;
	const index = sequenceFrameIndex({
		seconds,
		profile: { fps: 30, frames: 64, initialSpeed: scale },
	});
	// Small empty frames separate two full-resolution strips.
	if (index >= 4 && index <= 26) return { page: 1, images: [index - 4, 0] };
	if (index >= 36 && index <= 54) return { page: 2, images: [0, index - 36] };
	return { page: 0, images: [0, 0] };
}
export function tremorClock({
	animation,
	speed,
}: {
	animation?: Buffer | null;
	speed?: number;
}) {
	const track = animated({ animation });
	const light = track({ name: "ADBE_IE_6bef21f3d8718ceb19fdaaf-0001_0_1" }),
		mask = track({ name: "ADBE_IE_6bef21f3d8718ceb19fdaaf-0014_0_2" });
	const y = track({ name: "ADBE_Position_0_1", axis: 1 }),
		step = track({ name: "ADBE_IE_f27e10b94d011bf31c57ec1-0002_0_1" }),
		size = track({ name: "ADBE_IE_f27e10b94d011bf31c57ec1-0003_0_2" });
	const rate = speed === undefined ? 1 : 0.5 + 1.5 * speed;
	return ({ seconds }: FrameTime) => {
		const phase =
			rate < 0.51
				? 0.135
				: (((Math.round(seconds * 1e6) / 1e6) * rate) % 2.1) / 2.1;
		const point = { frame: phase * 63 };
		const flash = { frame: ((phase + 0.025) % 1) * 63 };
		return {
			shift: y(point) - 640,
			blur: (step(point) * size(point)) / 150,
			brightness: light(flash),
			mask: mask(flash),
		};
	};
}
function hue({ value, initial }: { value?: number; initial: number }) {
	return value === undefined
		? { hChange: 0, colIns: initial }
		: { hChange: value * 1.111 - 0.111, colIns: value * 10 };
}
export function flashMotionGraph({
	width,
	height,
	animation,
	values,
	stages,
}: {
	width: number;
	height: number;
	animation?: Buffer | null;
	values: LayerSession["values"];
	stages: readonly Buffer[];
}) {
	const graph = layerGraph({ width, height });
	const [color, range, background, luminance, speed] = values;
	const clock = tremorClock({ animation, speed });
	let layer = graph.stage({
		source: fragment({ bytes: stages[0], replace: { yMove: "qClock.x" } }),
		inputs: { inputImageTexture: 0, filterTex: -1, grayFilterTex: -2 },
		uniforms: hue({ value: background, initial: 1 }),
		clock: (f) => [clock(f).shift],
	});
	for (const [i, blurSize] of [5.01, 1].entries()) {
		layer = graph.stage({
			source: fragment({
				bytes: stages[i + 1],
				replace: { blurIns: "qClock.x" },
			}),
			inputs: { inputImageTexture: layer },
			uniforms: { blurSize },
			clock: (f) => [clock(f).blur],
		});
	}
	const w = Math.min(width, 360);
	layer = splitChannelGlow({
		plan: { width, height, graph },
		layer,
		materials: stages.slice(3),
		size: { width: w, height: Math.max(1, Math.floor((height * w) / width)) },
		spread: 0.116,
		channels: [1, 1.022, 1.022],
		mirror: true,
		quality: 30.4,
		color: [107 / 255, 139 / 255, 1],
		threshold: range === undefined ? 0.5 : 1 - range,
		brightness: (f) => clock(f).brightness,
		maskMix: (f) => clock(f).mask,
		tint: {
			...hue({ value: color, initial: 0 }),
			brightnessIns: luminance === undefined ? 1 : 0.5 + 1.5 * luminance,
		},
	});
	const source = fragment({
		bytes: stages[9],
		replace: { alphaFactor: "(step(.5,qClock.x)*srcColor.a)" },
	})
		.replace(
			"#define sucaiUV vUv",
			"#define sucaiUV ((vUv-.5)*qClock.yz+.5)\nuniform sampler2D secondPage;"
		)
		.replace(
			"texture2D(_MainTex,sucaiUV)",
			"(qClock.x>1.5?texture(secondPage,sucaiUV):texture(_MainTex,sucaiUV))"
		)
		.replace("1.0 / fgColor.a", "1.0 / max(fgColor.a,1.e-8)");
	graph.stage({
		source,
		inputs: {
			inputImageTexture: layer,
			_MainTex: -3,
			secondPage: -4,
			myfilter: -1,
		},
		uniforms: { usefilter: 0, blendMode: 0, filterHow: 1 },
		clock: ({ seconds }) => [
			tremorStrip({ seconds, speed }).page,
			Math.min(1, width / height),
			-Math.min(1, height / width),
		],
	});
	compositeLastLayer({ graph, topDown: true });
	return graph;
}
export function openFlashMotion(
	session: LayerSession & { kind: FlashMotionKind }
) {
	const graph = flashMotionGraph({
		...session,
		animation: session.data.animation,
		stages: materialStages(session),
	});
	return openLayerSession({
		...session,
		graph,
		images: ({ seconds }) =>
			tremorStrip({ seconds, speed: session.values[4] }).images,
	});
}
