import type { FaceLensOptions } from "./face-lens.js";
import { layerGraph } from "./layer-composition.js";
import { layerAnimation } from "./layer-animation.js";
import { cameraShutter } from "./layer-camera-shutter.js";
import { layerElapsed } from "./layer-session.js";
import { kineticGlow } from "./layer-kinetic.js";
import { inverseLensCoefficients } from "./lens-polynomial.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

type StretchOptions = Omit<FaceLensOptions, "profile" | "frameRate">;
function clamp({ x }: { x: number }) {
	return Math.max(0, Math.min(1, x));
}

export function stretchFocus({
	x,
	y,
	seconds,
	speed,
}: {
	x: number;
	y: number;
	seconds: number;
	speed: number;
}) {
	const frame = seconds * (speed + 0.00001) * 30;
	const enter = 1 - (1 - clamp({ x: (frame - 20.5) / 5.5 })) ** 5;
	const leave = 1 - clamp({ x: (frame - 46) / 10 });
	const vertical = leave < 0.5 ? 8 * leave ** 4 : 1 - 8 * (1 - leave) ** 4;
	const dx = (0.5 - x) * enter * leave ** 4;
	const dy = (x === 0.5 && y === 0.5 ? 0 : 0.65 - y) * enter * vertical;
	return { x: Math.fround(0.5 + dx) - 0.5, y: Math.fround(0.5 + dy) - 0.5 };
}

export function stretchTiming({
	seconds,
	values,
}: Pick<StretchOptions, "values"> & { seconds: number }) {
	const rate = values[4];
	const speed = rate === undefined ? 1 : 1.5 * rate;
	const time = layerElapsed({ seconds, speed });
	const fade = 1 - clamp({ x: (seconds - 80 / 30 / (speed + 0.00001)) / 0.3 });
	return {
		time,
		speed,
		fade,
		active: time < 3 || fade > 0,
		tracking: seconds * (speed + 0.00001) * 30 < 56,
	};
}

export function stretchCamera({
	width,
	height,
	values,
	script,
	shaders,
	readFace,
}: StretchOptions) {
	const [intensity = 0, blur = 0, light = 0, distort = 0] = values;
	const graph = layerGraph({ width, height });
	const read = layerAnimation({ animation: script });
	const prefix = "LumiMotionBlur2D_56-effect0#";
	const sample = ({ key }: { key: string }) =>
		read({ name: prefix + key + "#number" });
	const velocity = sample({ key: "vIntensity" });
	const position = [false, true].map((previous) => {
		const key = previous ? "ae_pre_" : "";
		const scaleX = sample({ key: key + "scale_x" }),
			scaleY = sample({ key: key + "scale_y" }),
			angle = sample({ key: key + "rotate" });
		return ({ time, fade }: { time: number; fade: number }) => {
			const scale = ({ value }: { value: number }) =>
				previous
					? Math.fround(value)
					: Math.fround(1 + fade * (value * (0.5 + intensity) - 1));
			return {
				scaleX: scale({ value: scaleX({ time }) }),
				scaleY: scale({ value: scaleY({ time }) }),
				rotation: angle({ time }),
			};
		};
	});
	const transform = read({ name: "LumiLayerTransform_56-trs#p0_scale#vector" });
	const amount = read({ name: "LumiRadialBlur_59-effect0#amount#number" });
	const glow = read({ name: "LumiGlow_76-effect0#glowIntensity#number" });
	const lens = read({ name: "LumiOpticsCompensation_85-effect0#fov#number" });
	let x = 0.5,
		y = 0.5;
	let clock = stretchTiming({ seconds: 0, values });
	const screen = screenParams({ width, height });
	const warped = graph.during({
		visible: () => clock.active,
		render: () => {
			const motion = cameraShutter({
				graph,
				width,
				height,
				bytes: shaders[0],
				minSamples: 6,
				maxSamples: 12,
				read: ({ seconds }) => {
					const { fade, speed } = clock;
					const offset = stretchFocus({ x, y, seconds, speed });
					const sample = { time: clock.time, fade };
					return {
						current: { ...offset, ...position[0](sample) },
						previous: { ...offset, ...position[1](sample) },
						anchorX: 0,
						anchorY: 0,
						intensity: velocity(clock),
						center: -0.25,
					};
				},
			});
			const scene = graph.place({
				layer: motion,
				edge: "mirror",
				pose: () => ({ scale: transform(clock) / 100 }),
			});
			const radial = graph.stage({
				source: fragment({
					bytes: shaders[1],
					replace: { u_intensity: "qClock.x" },
				}),
				inputs: { u_inputTexture: scene },
				uniforms: {
					u_ScreenParams: screen,
					u_inverseGammaCorrection: 0,
					u_gamma: 2.2,
					u_blurType: 0,
					u_center: [0.5, 0.5],
					u_quality: 100,
					u_normalizationSample: 50,
					u_sampleScale: 8,
					u_sampleBias: 5,
					u_dither: 0,
					u_weightDecay: 1,
					u_borderType: 1,
					u_blurAlpha: 1,
				},
				clock: () => [(amount(clock) * blur) / 80],
			});
			const lit = kineticGlow({
				graph,
				width,
				height,
				stages: shaders.slice(2, 6),
				layer: radial,
				targetScale: 1 - (55 / 100) * 0.75,
				threshold: () => 0.2,
				radius: 55,
				intensity: () => glow(clock) * light * 2.5,
			});
			return graph.stage({
				source: fragment({
					bytes: shaders[6],
					replace: { u_distortParam1: "qClock.x", u_distortParam2: "qClock.y" },
				}),
				inputs: { u_inputTexture: lit },
				uniforms: {
					u_center: [0.5, 0.5],
					u_fovXScale: 1,
					u_fovYScale: height / width,
					u_inverseLensDistortion: 1,
					u_fillBorders: 0,
				},
				clock: () =>
					inverseLensCoefficients({
						turn: (lens(clock) * distort * 1.67) / 180,
					}),
			});
		},
	});
	// The authored antialiasing pass still filters edges after the lens stops.
	const resolve = fragment({ bytes: shaders[7] })
		.replace(
			"void main",
			`uniform sampler2D qRest;
vec4 fetchWarp(vec2 uv){return qClock.x>0. ? texture(u_inputTexture,uv) : texture(qRest,uv);}
void main`
		)
		.replace(/texture2D\(u_inputTexture,\s*/g, "fetchWarp(");
	if (!resolve.includes("fetchWarp(v_uv"))
		throw new Error("Missing stretch resolve.");
	graph.stage({
		source: resolve,
		inputs: { u_inputTexture: warped, qRest: 0 },
		clock: () => [Number(clock.active)],
		uniforms: { u_ScreenParams: screen },
	});
	return {
		...graph,
		indices: () => [],
		update: ({ seconds }: { seconds: number }) => {
			clock = stretchTiming({ seconds, values });
			const point = readFace?.()?.points[44];
			if (point) {
				x = Math.fround(point.x / width);
				y = Math.fround(1 - point.y / height);
			}
		},
	};
}
