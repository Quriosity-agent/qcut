import { cameraFade } from "./camera-flash-motion.js";
import { topDownSampler } from "./layer-sampling.js";
import { pairedShaders, planeGeometry } from "./layer-vertex.js";
import type { layerAnimation } from "./layer-animation.js";
import type { FrameTime, LayerGraph } from "./layer-composition.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { layerElapsed, layerSpeed } from "./layer-session.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import type { PORTRAIT_COINS } from "./portrait-coin-presets.js";

interface CoinOptions {
	mesh?: Buffer;
	graph: LayerGraph;
	width: number;
	height: number;
	streams: (typeof PORTRAIT_COINS)[0]["streams"];
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
	read: ReturnType<typeof layerAnimation>;
}
export function coinMotion({
	values,
	read,
	streams,
}: Pick<CoinOptions, "values" | "read" | "streams">) {
	const [
		luminance = 1,
		soft = 0.8,
		blur = 0.5,
		size = 0,
		speed,
		distortion = 1,
	] = values;
	const rate = layerSpeed({ speed });
	const fade = ({ seconds, duration }: FrameTime) =>
		cameraFade({ seconds, duration, tail: 0.3 });
	const phase = ({ seconds }: Pick<FrameTime, "seconds">) =>
		layerElapsed({ seconds, speed: rate });
	// Native also rounds the phase × fps product to float before truncating.
	const frames = streams.map(
		({ fps, strips: [strip] }) =>
			({ time }: { time: number }) =>
				Math.floor(Math.fround(Math.fround(time) * fps)) % strip.frames
	);
	const position = ["ae_pre_", ""].map((prefix) => {
		const key = "lumi_motion_blur_2d_925-effect0#" + prefix;
		const name = key + "position#vector";
		const x = read({ name }),
			y = read({ name, axis: 1 }),
			sx = read({ name: key + "scale_x#number" }),
			sy = read({ name: key + "scale_y#number" });
		return ({ time }: { time: number }) => [
			x({ time }) - 0.5,
			y({ time }) - 0.5,
			sx({ time }),
			sy({ time }),
		];
	});
	const zoom = read({ name: "Radial_Blur_Root_290-effect0#Amount#number" });
	const hueX = read({ name: "StrongSharp_290-effect1#offset_x#number" });
	const hueY = read({ name: "StrongSharp_290-effect1#offset_y#number" });
	const twist = read({ name: "LumiBlit_294-effect0#uvbland#number" });
	const ev = read({ name: "Exposure_Root_775-effect0#exposure#number" });
	return {
		size: 1 + size,
		twist: ({ time }: FrameTime) => (twist({ time }) / 100) * distortion * 1.25,
		phase,
		indices: ({ seconds }: Pick<FrameTime, "seconds">) => {
			const time = phase({ seconds }) % 3;
			return { clips: [], streams: frames.map((channel) => channel({ time })) };
		},
		fade,
		glow: (frame: FrameTime) => 1.25 * soft * fade(frame),
		exposure: (frame: FrameTime) => 1.25 * luminance * ev(frame) * fade(frame),
		blur: ({ time }: FrameTime) => 2 * blur * zoom({ time }),
		offsets: ({ time }: FrameTime) => [
			(hueX({ time }) - 0.5) * 0.4,
			(hueY({ time }) - 0.5) * 0.4,
		],
		pose: ({ time }: FrameTime) => {
			const before = position[0]({ time }),
				current = position[1]({ time });
			return current.map((v, i) => 0.25 * before[i] + 0.75 * v);
		},
	};
}

export function coinLayers(options: CoinOptions) {
	const { graph, width, height, shaders, streams } = options;
	const screen = screenParams({ width, height });
	const motion = coinMotion(options);
	function sequence({ index }: { index: 0 | 1 }) {
		const strip = streams[index].strips[0];
		return graph.stage({
			source: topDownSampler({
				source: fragment({ bytes: shaders[0], replace: { seqop: "qClock.x" } }),
				sampler: "u_seqTexture",
				before: "vec4 getVideoColor(",
			}),
			inputs: { u_seqTexture: -2 - index },
			uniforms: {
				u_convertAlpha: 0,
				u_cropType: 0,
				u_seqTexSize: [strip.width, strip.height],
				u_ScreenParams: screen,
				seqsize: motion.size,
			},
			clock: (frame) => [motion.fade(frame)],
		});
	}
	const backdrop = sequence({ index: 0 });
	const base = graph.blend({ background: 0, foreground: backdrop });
	const actor = graph.stage({
		source: fragment({ bytes: shaders[1] }),
		inputs: { u_albedo: 0, mask: -1, contour: 0 },
		uniforms: { maskColor: [1, 1, 1], maskAlpha: 0, outputType: 1 },
	});
	const portrait = graph.blend({ background: base, foreground: actor });
	const fringe = graph.during({
		visible: (frame) => frame.time < 0.4,
		render: () => {
			const zoom = graph.stage({
				source: fragment({
					bytes: shaders[2],
					replace: { u_Amount: "qClock.x" },
				}),
				inputs: { u_InputTex: portrait },
				uniforms: {
					u_Center: [0.5, 0.5],
					u_ScreenParams: screen,
					u_Quality: 64,
				},
				clock: (frame) => [motion.blur(frame)],
			});
			return graph.stage({
				source: fragment({
					bytes: shaders[3],
					replace: { offset_x: "qClock.x", offset_y: "qClock.y" },
				}),
				inputs: { inputImageTexture: zoom },
				uniforms: {},
				clock: motion.offsets,
			});
		},
	});
	const colored = graph.blend({ background: portrait, foreground: fringe });
	if (!options.mesh) throw new Error("Missing portrait lens geometry.");
	const surface = planeGeometry({ bytes: options.mesh });
	const projected = pairedShaders({
		mesh: true,
		fragment: shaders[12],
		vertex: shaders[13],
		replace: { u_Twist: "qClock.x" },
	});
	const warped = graph.during({
		// The plane still offsets a few border vertices after the twist stops.
		visible: (f) => f.time <= 1,
		render: () =>
			graph.stage({
				...projected,
				geometry: surface,
				inputs: { u_InputTexture: colored },
				uniforms: { powerbland: 1 },
				clock: (frame) => [motion.twist(frame)],
			}),
	});
	const layer = graph.blend({ background: colored, foreground: warped });
	const coins = sequence({ index: 1 });
	const stack = graph.blend({ background: layer, foreground: coins });
	const bright = graph.stage({
		source: fragment({
			bytes: shaders[4],
			replace: { u_Intensity: "qClock.x" },
		}),
		inputs: { u_InputTex: stack },
		uniforms: {
			u_Alpha: 1,
			u_Offset: 0,
			u_GrayscaleCorrect: 1,
			use_linear_light: 0,
		},
		clock: (frame) => [motion.exposure(frame)],
	});
	const w = Math.min(360, width);
	const light = splitChannelGlow({
		plan: { graph, width, height },
		layer: bright,
		materials: shaders.slice(5, 11),
		size: { width: w, height: Math.max(1, Math.floor((height * w) / width)) },
		brightness: motion.glow,
		channels: [1, 1.2, 1.4, 1],
		spread: 0.03,
		threshold: 0.5,
		color: [1, 0.706914, 0.308601],
		mirror: true,
	});
	// With zero shutter duration all six samples coincide at three quarters of the step.
	const source = fragment({ bytes: shaders[11] })
		.replaceAll(/u_positionVec2Vector\[[0-5]\]/g, "qClock.xy")
		.replaceAll(/u_scaleVec2Vector\[[0-5]\]/g, "qClock.zw")
		.replaceAll(/u_rotationFloatVector\[[0-5]\]/g, "0.")
		.replaceAll(/u_pivotVec2Vector\[[0-5]\]/g, "vec2(0.)");
	graph.stage({
		source,
		inputs: { inputImageTexture: light },
		uniforms: {
			minSamples: 2,
			maxSamples: 0.02,
			mirrorEdge: 1,
			u_ScreenParams: screen,
		},
		clock: motion.pose,
	});
	return {
		...graph,
		indices: motion.indices,
		timing: (frame: FrameTime) =>
			graph.timing({ ...frame, time: motion.phase(frame) }),
	};
}
