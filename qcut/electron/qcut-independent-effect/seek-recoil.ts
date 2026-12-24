import { layerGraph, type FrameTime } from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { animated } from "./seek-imaging-stages.js";
import { spinSource } from "./layer-kinetic-spin.js";
import { fragment, materialStages } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";
import { compositeLastLayer } from "./source-composite.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { SEEK_RECOIL_PRESETS } from "./seek-recoil-presets.js";
export type RecoilKind = (typeof SEEK_RECOIL_PRESETS)[number]["kind"];
export function isRecoil(kind: string): kind is RecoilKind {
	return SEEK_RECOIL_PRESETS.some((p) => p.kind === kind);
}
function gain({
	value,
	pivot,
	min = 0.5,
}: {
	value: number;
	pivot: number;
	min?: number;
}) {
	return value <= pivot
		? min + ((1 - min) * value) / pivot
		: 1 + (value - pivot) / (1 - pivot);
}
export function recoilClock({
	animation,
	values,
}: {
	animation?: Buffer | null;
	values: LayerSession["values"];
}) {
	const [speed = 0.66, rotate = 0.5, range = 0.7, blur = 0.6, light = 0.5] =
		values;
	const rate = gain({ value: speed, pivot: 0.66 }),
		spin = gain({ value: rotate, pivot: 0.5 }),
		size = gain({ value: range, pivot: 0.7 }),
		strength = gain({ value: blur, pivot: 0.6, min: 0 });
	const track = animated({ animation });
	const motion = "ADBE_IE_4817f0781a347b5a7e5599e-";
	const rotation = track({ name: motion + "0001_0_0" }),
		x = track({ name: motion + "0003_0_1" }),
		y = track({ name: motion + "0003_0_1", axis: 1 }),
		scale = track({ name: motion + "0004_0_2" }),
		shutter = track({ name: motion + "0006_0_4" });
	const lens = track({ name: "BCC_Fast_Lens_Blur_9961714_0_5" });
	const brightness = track({
			name: "ADBE_IE_6bef21f3d8718ceb19fdaaf-0001_0_6",
		}),
		spread = track({ name: "ADBE_IE_6bef21f3d8718ceb19fdaaf-0006_0_7" }),
		radial = track({ name: "BCC_RADIALBLUR_1002_0_8" });
	return ({ seconds, duration }: FrameTime) => {
		const t = Math.round(seconds * 1e6) / 1e6;
		const progress = ((t * rate) / 3) % 1;
		const fade = Math.max(0, Math.min(1, (Math.max(3, duration) - t) / 0.3));
		// The camera uses a 90-frame loop, but the last AE key sets the curve span.
		const frame = Math.max(1 / 90, progress) * 88.00009;
		const current = { frame };
		const pose = ({ frame }: { frame: number }) => [
			(x({ frame }) / 1080 - 0.5) * fade,
			(y({ frame }) / 1920 - 0.5) * fade,
			1 + (scale({ frame }) / 100 - 1) * size * fade,
			rotation({ frame }) * spin * fade,
		];
		const start = pose(current),
			prev = pose({ frame: Math.max(0, progress - 1 / 90) * 88.00009 });
		const amount = (shutter(current) / 100) * strength * fade;
		const end = start.map((p, i) => p + (p - prev[i]) * amount);
		const aperture = (lens(current) * fade) / 79;
		return {
			motion: [...end, ...start],
			brightness: brightness(current) * light * 2 * fade * 0.33 * 0.4,
			spread: spread(current) * fade,
			radial: (radial(current) * fade) / 200,
			aperture,
			sample: aperture ** 0.35,
		};
	};
}
function polygonSource({ bytes }: { bytes: Buffer }) {
	// Only the aperture rim contributes when the interior gain is zero.
	return fragment({
		bytes,
		replace: {
			intensity: "qClock.x",
			u_ScreenParams: "vec4(qExtra.zw,1.+1./qExtra.zw)",
		},
	})
		.replace(
			/for\s*\(float i=0\.;i<30\.;i\+\+\)/,
			"if(regionIns>0.)for(float i=0.;i<30.;i++)"
		)
		.replace("posVec[0])", "getPos(0))")
		.replace("uv0,blurSize,", "uv0,qClock.y,")
		.replace(
			/uniform vec2 posVec\[10\];[\s\S]*?mat2 rot2/,
			`
 vec2 getPos(int corner){
 float a=.519+6.283*float(corner%6)/6.;
 return vec2(-sin(a),cos(a))*11.;
 }
 mat2 rot2`
		);
}
export function recoilGraph({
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
	const sample = recoilClock({ animation, values }),
		screen = screenParams({ width, height });
	let cached:
		| { frame: FrameTime; state: ReturnType<typeof sample> }
		| undefined;
	function clock(frame: FrameTime) {
		if (cached?.frame !== frame) cached = { frame, state: sample(frame) };
		return cached.state;
	}
	const [motion, x, y, star, expand, ...glow] = stages;
	let layer = graph.stage({
		source: spinSource({ bytes: motion }),
		inputs: { inputImageTexture: 0 },
		uniforms: {
			u_ScreenParams: screen,
			minSamples: 10,
			maxSamples: 10,
			mirrorEdge: 1,
		},
		clock: (f) => clock(f).motion,
	});
	for (const bytes of [y, x]) {
		layer = graph.stage({
			source: fragment({ bytes, replace: { u_Sample: "qClock.x" } }),
			inputs: { inputImageTexture: layer },
			uniforms: { u_ScreenParams: screen },
			clock: (f) => [15.4 * clock(f).sample],
		});
	}
	layer = graph.stage({
		clockSize: true,
		source: polygonSource({ bytes: star }),
		inputs: { inputImageTexture: layer },
		uniforms: { u_lineNum: 6, quality: 0, regionIns: 0, lightIns: 0.139 },
		clock: (f) => {
			const { aperture, sample } = clock(f);
			const scale = 1 - 0.75 * sample;
			return [
				sample,
				5.25 * aperture,
				0,
				0,
				0,
				0,
				Math.max(1, Math.floor(width * scale)),
				Math.max(1, Math.floor(height * scale)),
			];
		},
	});
	layer = graph.stage({
		source: fragment({ bytes: expand }),
		inputs: { inputTexture: layer },
		uniforms: {},
	});
	const w = Math.min(360, width);
	layer = splitChannelGlow({
		plan: { width, height, graph },
		layer,
		materials: glow,
		threshold: 0.5,
		spread: 0.1,
		brightness: (f) => clock(f).brightness,
		horizontalSpread: (f) => clock(f).spread,
		mirror: true,
		channels: [1, 1.2, 1.4, 1],
		size: { width: w, height: Math.max(1, Math.floor((height * w) / width)) },
	});
	graph.stage({
		source: fragment({
			bytes: stages[11],
			replace: { u_intensity: "qClock.x" },
		}),
		inputs: { u_inputTexture: layer },
		uniforms: {
			u_inverseGammaCorrection: 0,
			u_gamma: 2.2,
			u_center: [0.5, 0.5],
			u_quality: 20,
			u_blurType: 0,
			u_normalizationSample: 50,
			u_sampleScale: 15,
			u_sampleBias: 20,
			u_dither: 0,
			u_weightDecay: 1,
			u_borderType: 0,
			u_blurAlpha: 1,
		},
		clock: (f) => [clock(f).radial],
	});
	compositeLastLayer({ graph, topDown: true });
	return graph;
}
export function openRecoil(session: LayerSession & { kind: RecoilKind }) {
	const graph = recoilGraph({
		...session,
		animation: session.data.animation,
		stages: materialStages(session),
	});
	return openLayerSession({ ...session, graph });
}
