import { primedClipFrame } from "./clip-clock.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { lightingGlow, lightingLut } from "./lighting-glow.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

type Stamp = Pick<FrameTime, "seconds" | "duration">;
export function glitterClock({
	speed,
	frameRate,
}: {
	speed: number;
	frameRate: number;
}) {
	const rate = 0.5 + 1.5 * Math.fround(speed);
	const period = 3 / rate;
	const position = ({ time }: { time: number }) => {
		const elapsed = (Math.round(time * 1e6) * rate) / 1e6;
		const lap = Math.floor(elapsed / 3);
		return { lap, offset: Math.floor((elapsed - 3 * lap) * 30) };
	};
	return ({ seconds, duration }: Stamp) => {
		const index = primedClipFrame({ seconds, period, position, frameRate });
		const intensity = Math.min(
			1,
			Math.max(0, (Math.max(3, duration) - seconds) / 0.3)
		);
		return { index, intensity };
	};
}

export function portraitGlitterFall({
	width,
	height,
	frameRate,
	shaders,
	values,
}: {
	width: number;
	height: number;
	frameRate: number;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
}) {
	if (shaders.length !== 15) throw new Error("Incomplete glitter material.");
	const [
		speed = 0.15,
		count = 0.45,
		animation = 0.8,
		size = 0.5,
		luminance = 0.9,
		filter = 0.45,
	] = values;
	const [exposure, fall, blend, shrink, gaussian, cutout, over] = shaders;
	const graph = layerGraph({ width, height });
	const at = glitterClock({ speed, frameRate });
	let strength = 1;
	const backing = graph.stage({
		source: fragment({ bytes: exposure, replace: { u_Intensity: "qClock.x" } }),
		inputs: { u_InputTex: 0 },
		uniforms: {
			u_Offset: 0,
			u_GrayscaleCorrect: 1,
			use_linear_light: 0,
			u_Alpha: 1,
		},
		clock: (f) => {
			strength = at(f).intensity;
			return [-1.2 * strength];
		},
	});
	const ratio = width / height / (9 / 16);
	const fit = [Math.min(1, ratio), Math.min(1, 1 / ratio)];
	const spark = graph.stage({
		source: fragment({ bytes: fall, replace: { u_black: "qClock.x" } }).replace(
			"#define v_uv1 vUv",
			"uniform vec2 fit;\n#define v_uv1 ((vUv-vec2(.5,1.))*fit*vec2(1.,-1.)+vec2(.5,90./1920.))"
		),
		inputs: { u_tex: -4 },
		uniforms: { fit: fit.map((v) => v / (0.35 + 0.65 * size)) },
		clock: () => [1 - count * strength],
	});
	const coat = graph.stage({
		source: fragment({
			bytes: blend,
			replace: { u_opacity1: "qClock.x" },
		}).replace(
			"#define v_uv1 vUv",
			"uniform vec2 fit;\n#define v_uv1 ((vUv-.5)*fit*vec2(1.,-1.)+.5)"
		),
		inputs: { u_FBOTexture: backing, u_src1: -3, u_src2: spark },
		uniforms: { fit: fit.map((v) => v / (0.65 + 0.65 * size)), u_opacity2: 1 },
		clock: () => [animation * strength],
	});
	const half = {
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
	};
	const unit = Math.min(width, height) / 720;
	let matte = graph.stage({
		...half,
		source: fragment({ bytes: shrink }),
		inputs: { u_base: -1 },
		uniforms: { u_step: [unit / width, unit / height], u_radius: 20 },
	});
	const blur = fragment({ bytes: gaussian });
	for (const angle of [0, 90]) {
		const canvas = angle === 0 ? { width, height } : half;
		matte = graph.stage({
			...canvas,
			source: blur,
			inputs: { u_InputTex: matte },
			uniforms: {
				u_ScreenParams: screenParams(canvas),
				u_Steps: 1,
				u_Sample: 35,
				u_ExpandFlag: 0,
				u_Angle: angle,
			},
		});
	}
	const subject = graph.stage({
		source: fragment({ bytes: cutout }),
		inputs: { u_base: 0, u_mask: matte },
		uniforms: {},
	});
	const composite = graph.stage({
		source: fragment({ bytes: over }),
		inputs: { u_base: coat, u_src1: subject },
		uniforms: {},
	});
	const glow = lightingGlow({
		width,
		height,
		graph,
		layer: composite,
		materials: shaders.slice(7, 13),
		brightness: () => strength * luminance,
		threshold: 0.18,
		spread: 0.03,
	});
	const tinted = lightingLut({
		graph,
		layer: glow,
		bytes: shaders[13],
		intensity: () => strength * filter,
	});
	graph.stage({
		source: fragment({ bytes: shaders[14] }),
		inputs: { u_FBOTexture: composite, u_mask: subject, u_src1: tinted },
		uniforms: {},
	});
	return {
		...graph,
		indices: (stamp: Stamp) => {
			const { index } = at(stamp);
			return { clips: [index, index], streams: [] };
		},
	};
}
