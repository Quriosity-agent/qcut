import { layerGraph, type FrameTime } from "./layer-composition.js";
import { layerAnimation } from "./layer-animation.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import {
	blurPair,
	screenParams,
	edgeSharpen,
	sobelSource,
	reducedEdgeSize,
} from "./seek-edge-pass.js";
import { compositeLastLayer } from "./source-composite.js";
import { SEEK_FLICKER_PRESETS } from "./seek-flicker-presets.js";
export type FlickerKind = (typeof SEEK_FLICKER_PRESETS)[number]["kind"];
export function isFlicker(kind: string): kind is FlickerKind {
	return SEEK_FLICKER_PRESETS.some((p) => p.kind === kind);
}
export function flickerClock({
	animation,
	values,
}: {
	animation?: Buffer | null;
	values: LayerSession["values"];
}) {
	const [, luminance = 1, background = 0.5, power = 0.6, , speed = 0.33] =
		values;
	const track = layerAnimation({ animation, trackTable: "ae_attribute" });
	const x = track({ name: "ADBE_Position_5_3" });
	const y = track({ name: "ADBE_Position_5_3", axis: 1 });
	const zoom = track({ name: "ADBE_Scale_5_4" });
	const edge = track({ name: "ADBE_Opacity_4_2" });
	const exposure = track({ name: "ADBE_IE_5a1ff1b7caffac514aaba44_0001_0_0" });
	function rgb(axis: number) {
		const channel = track({
			name: "ADBE_IE_6bef21f3d8718ceb19fdaaf_0002_1_1",
			axis,
		});
		return (time: number) => Math.max(0, Math.min(1, channel({ time }) / 255));
	}
	const red = rgb(0),
		green = rgb(1),
		blue = rgb(2);
	// The camera rate changes independently of the 75-frame color cycle.
	function frame({ seconds }: FrameTime) {
		return ((Math.round(seconds * 1e6) / 1e6) % 3) * 25;
	}
	function placement(time: number) {
		const gain = (power * 5) / 3;
		const scale = (zoom({ time }) / 100 - 1) * gain + 1;
		return [
			((x({ time }) - 540) / 1080) * gain,
			((y({ time }) - 960) / 1920) * gain,
			scale,
			scale,
		];
	}
	return {
		motion: (f: FrameTime) => {
			const t = (frame(f) * (0.5 + 1.5 * speed)) % 75;
			return [...placement(t), ...placement(Math.max(0, t - 1))];
		},
		edge: (f: FrameTime) => [(edge({ time: frame(f) }) / 100) * luminance],
		tone: (f: FrameTime) => {
			const t = frame(f);
			return [
				red(t),
				green(t),
				blue(t),
				exposure({ time: t }) * background * 2,
			] as const;
		},
	};
}
export function flickerGraph({
	width,
	height,
	values,
	stages,
	animation,
}: Pick<LayerSession, "width" | "height" | "values"> & {
	stages: readonly Buffer[];
	animation?: Buffer | null;
}) {
	const graph = layerGraph({ width, height });
	const plan = { graph, width, height };
	const clocks = flickerClock({ animation, values });
	const [color = 0.5, luminance = 1, , , sharp = 0.6] = values;
	const base = graph.stage({
		source: fragment({ bytes: stages[0] }),
		inputs: { u_albedo: 0, filterTex: -1 },
		uniforms: { filterIntensity: 1 },
	});
	const motion = (layer: number) =>
		graph.stage({
			source: fragment({
				bytes: stages[1],
				replace: {
					CurrOffset: "qClock.xy",
					CurrScale: "qClock.zw",
					PrevOffset: "qExtra.xy",
					PrevScale: "qExtra.zw",
				},
			}),
			inputs: { inputImageTexture: layer },
			uniforms: {
				u_ScreenParams: screenParams(plan),
				CurrRotate: 0,
				PrevRotate: 0,
				vIntensity: 2.5,
				vCenter: 0,
				minSamples: 16,
				maxSamples: 16,
				curveOffset: 0,
			},
			clock: clocks.motion,
		});
	const first = motion(base);
	const small = reducedEdgeSize(plan);
	const detail = graph.stage({
		...small,
		source: sobelSource({ bytes: stages[2] }),
		inputs: { inputImageTexture: base },
		uniforms: {
			u_ScreenParams: screenParams(small),
			grayColor: 0,
			lowerLimit: 0,
			upperLimit: 1,
			brightness: 1,
		},
	});
	const soft = blurPair({
		...plan,
		blur: stages[3],
		input: detail,
		scale: 0.5,
		count: 45,
	});
	const second = motion(soft);
	const summed = graph.stage({
		source: fragment({ bytes: stages[4], replace: { alpha: "qClock.x" } }),
		inputs: { motionTex: first, motion1Tex: second },
		uniforms: {},
		clock: clocks.edge,
	});
	const layer = edgeSharpen({
		...plan,
		materials: [stages[5], stages[3], stages[6]],
		layer: summed,
		samples: 12,
		quantity: 10 * sharp,
		corner: { image: -2, amount: luminance },
	});
	const w = Math.min(width, 180);
	splitChannelGlow({
		plan,
		layer,
		materials: stages.slice(7),
		brightness: () => 2 * color,
		threshold: 0.57,
		spread: 0.049,
		mirror: true,
		quality: 29.9,
		size: { width: w, height: Math.max(1, Math.floor((height * w) / width)) },
		tone: clocks.tone,
	});
	compositeLastLayer({ graph, topDown: true });
	return graph;
}
export function openFlicker(session: LayerSession & { kind: FlickerKind }) {
	const graph = flickerGraph({
		...session,
		animation: session.data.animation,
		stages: materialStages(session),
	});
	return openLayerSession({ ...session, graph, timing: { duration: 3 } });
}
