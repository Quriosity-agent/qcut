import { LAYER_PRISM_PRESETS } from "./layer-prism-presets.js";
import { layerAnimation } from "./layer-animation.js";
import { referenceSize } from "./layer-blur.js";
import { layerGraph } from "./layer-composition.js";
import { spinSource } from "./layer-kinetic-spin.js";
import {
	layerSpeed,
	openLayerSession,
	type LayerSession,
} from "./layer-session.js";
import type { ClipPin } from "./layer-video.js";
import { fragment, materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";

export type PrismKind = (typeof LAYER_PRISM_PRESETS)[number]["kind"];
export function isPrism(kind: string): kind is PrismKind {
	return LAYER_PRISM_PRESETS.some((p) => p.kind === kind);
}
export function nearestPlate({
	width,
	height,
	clips,
}: {
	width: number;
	height: number;
	clips: readonly ClipPin[];
}) {
	const target = width / height;
	if (!Number.isFinite(target) || target <= 0)
		throw new Error("Invalid plate aspect.");
	let best: ClipPin | null = null;
	let distance = Number.POSITIVE_INFINITY;
	for (const clip of clips) {
		const d = Math.abs(target - clip.width / clip.height);
		if (d < distance) {
			best = clip;
			distance = d;
		}
	}
	if (!best) throw new Error("Missing aspect plate.");
	return best;
}
// Only the video runs at the slider rate. The three-second composition
// resets the key, while the decoder only primes on the first traversal.
export function prismFrame({
	seconds,
	sourceTime,
	rate,
	clip,
}: {
	seconds: number;
	sourceTime: number;
	rate: number;
	clip: Pick<ClipPin, "fps" | "frames">;
}) {
	const index = sourceTime * rate * clip.fps;
	const prime = seconds < 3 && index < clip.frames;
	return Math.max(0, (Math.floor(index) % clip.frames) - Number(prime));
}
export async function openPrism(session: LayerSession & { kind: PrismKind }) {
	const {
		width,
		height,
		values: [opacity = 1, size = 0, blur = 0.5, color = 0.5, speed],
		profile,
		data,
	} = session;
	const graph = layerGraph(session);
	const track = layerAnimation({ animation: data.animation });
	const amount = track({
		name: "LuaGaussianBlur_2114886738-effect0#intensity#number",
	});
	const zoom = track({
		name: "lumi_motion_blur_2d_2114886676-effect0#scale_x#number",
	});
	const previous = track({
		name: "lumi_motion_blur_2d_2114886676-effect0#ae_pre_scale_x#number",
	});
	const video = track({
		name: "LumiAnimSeqLoadAndCrop_2114886729-effect0#seqTime#number",
	});
	const [x, y, spin, plate, tint, blend] = materialStages(session);
	const screen = [width, height, 1 + 1 / width, 1 + 1 / height];
	let layer = 0;
	for (const axis of ["X", "Y"]) {
		const step =
			(referenceSize(session) * 0.002) / (axis === "X" ? width : height);
		layer = graph.stage({
			source: fragment({
				bytes: axis === "X" ? x : y,
				replace: {
					["u_sample" + axis]: "qClock.x",
					["u_sigma" + axis]: "qClock.y",
				},
			}),
			inputs: { u_inputTexture: layer },
			uniforms: {
				["u_step" + axis]: step,
				u_borderType: 0,
				u_blurAlpha: 1,
				u_gamma: 2.2,
				u_inverseGammaCorrection: 1,
			},
			clock: ({ time }) => {
				const samples = amount({ time }) * blur * 2;
				return [samples, (samples * step) / 2.5];
			},
		});
	}
	const base = graph.stage({
		source: spinSource({ bytes: spin }),
		inputs: { inputImageTexture: layer },
		uniforms: {
			u_ScreenParams: screen,
			minSamples: 2,
			maxSamples: 24,
			mirrorEdge: 0,
		},
		clock: ({ time }) => {
			const scale = zoom({ time }) * 0.75 + previous({ time }) * 0.25;
			return [0, 0, scale, 0, 0, 0, scale, 0];
		},
	});
	const clip = nearestPlate({ width, height, clips: profile.clips ?? [] });
	const ray = graph.stage({
		source: fragment({ bytes: plate }).replace(
			"#define uv0 vUv",
			"#define uv0 vec2(vUv.x,1.-vUv.y)"
		),
		inputs: { u_inputTexture: -1, u_seqTexture: -1 },
		uniforms: {
			u_convertAlpha: 0,
			u_scale: [size + 1, size + 1],
			u_seqTexSize: [clip.width, clip.height],
			u_ScreenParams: screen,
			u_cropType: 1,
			u_edgeType: 1,
			u_opacity: opacity,
		},
	});
	const source = graph.stage({
		source: fragment({ bytes: tint }),
		inputs: { u_inputTexture: ray },
		uniforms: { u_intensity: color + 0.5 },
	});
	const final = graph.stage({
		source: fragment({ bytes: blend }),
		inputs: { u_SourceTexture: source, u_BaseTexure: base },
		uniforms: { u_BlendMode: 12, u_NeedBlend: 1, u_layerType: 1 },
	});
	graph.stage(sourceOverStage({ layer: final }));
	return openLayerSession({
		...session,
		graph,
		clips: [clip],
		video: ({ time, seconds }) => [
			prismFrame({
				seconds,
				sourceTime: video({ time }),
				rate: layerSpeed({ speed }),
				clip,
			}),
		],
	});
}
