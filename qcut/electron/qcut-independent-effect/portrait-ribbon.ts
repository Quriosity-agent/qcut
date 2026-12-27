import { seekSeconds } from "./effect-clock.js";
import {
	layerGraph,
	type LayerGraph,
	type FrameTime,
} from "./layer-composition.js";
import { withFeedback } from "./portrait-feedback.js";
import type { PORTRAIT_RIBBONS } from "./portrait-ribbon-presets.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

interface Size {
	width: number;
	height: number;
}
interface Ribbon extends Size {
	frameRate: number;
	maskWidth: number;
	maskHeight: number;
	profile: (typeof PORTRAIT_RIBBONS)[number];
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
}
type Options = ReturnType<typeof ribbonSettings>;
type Plan = Ribbon & { graph: LayerGraph; settings: Options; half: Size };

export function ribbonSettings({
	profile,
	values,
}: Pick<Ribbon, "profile" | "values">) {
	const [amount, background = 1, size, rotation, light] = values;
	const rainbow = profile.layout === "rainbow";
	return {
		rainbow,
		background,
		intensity: amount ?? 1,
		scale: size === undefined ? 1 : 0.8 + 1.2 * size,
		rate: rainbow || rotation === undefined ? 1 : 0.5 + 1.5 * rotation,
		angle: rainbow && rotation !== undefined ? 0.04 * rotation - 0.02 : 0.02,
		blur: rainbow && size !== undefined ? 18 * size : 18,
		gain: light === undefined ? 1 : 0.5 + 2 * light,
		spread: rainbow
			? size === undefined
				? 1
				: size * 2
			: amount === undefined
				? 1
				: amount * 3,
		distance: rainbow
			? size === undefined
				? 2
				: size * 4
			: amount === undefined
				? 2
				: amount * 3,
	};
}

export function ribbonCenter({
	bytes,
	width,
	height,
}: Size & { bytes: Uint8Array }) {
	if (bytes.length !== width * height)
		throw new Error("Unexpected ribbon mask size.");
	let left = width,
		top = height,
		right = 0,
		bottom = 0;
	for (let i = 0; i < bytes.length; i++) {
		if (bytes[i] === 0) continue;
		const x = i % width,
			y = Math.floor(i / width);
		left = Math.min(left, x);
		top = Math.min(top, y);
		right = Math.max(right, x + 1);
		bottom = Math.max(bottom, y + 1);
	}
	return right
		? [(left + right) / (2 * width), 1 - (top + bottom) / (2 * height)]
		: [0.5, 0.5];
}

function ribbonFragment(args: Parameters<typeof fragment>[0]) {
	// Both mixes declare a local vec2 named pixel, shadowing the shared output.
	return fragment(args).replace(
		/(out vec4|#define gl_FragColor) pixel\b/g,
		"$1 ribbonColor"
	);
}
function silhouette({ settings, graph, shaders, half, width, height }: Plan) {
	const { rainbow, spread, blur } = settings;
	const full = { width, height };
	const pass = ({
		target,
		index,
		source,
		uniforms,
	}: {
		target: Size;
		index: number;
		source: number;
		uniforms: Record<string, number>;
	}) =>
		graph.stage({
			...target,
			source: fragment({ bytes: shaders[index] }),
			inputs: { inputImageTexture: source },
			uniforms: { u_ScreenParams: screenParams(target), ...uniforms },
		});
	const bands = {
		blurSize0: rainbow ? -6.6 : -2,
		blurAdjust: rainbow ? spread : 1,
		blurSize2: 2.4,
		blurSize3: 4.1,
		blurSize4: 5.1,
	};
	const narrow = pass({ target: half, index: 0, source: -1, uniforms: bands });
	const inner = pass({
		target: rainbow ? half : full,
		index: 1,
		source: narrow,
		uniforms: bands,
	});
	const feather = { blurAdjust: spread, blurSize5: Math.fround(6.6) };
	const wide = pass({ target: half, index: 2, source: -1, uniforms: feather });
	const outer = pass({
		target: full,
		index: 3,
		source: wide,
		uniforms: feather,
	});
	const mask = graph.stage({
		...half,
		source: ribbonFragment({ bytes: shaders[4] }),
		inputs: {
			mask5Tex: outer,
			mask1Tex: -1,
			mask0234Tex: inner,
			colTex: rainbow ? -2 : 0,
		},
		uniforms: { u_ScreenParams: screenParams(half) },
	});
	const x = pass({
		target: half,
		index: 5,
		source: mask,
		uniforms: { blurSize: blur },
	});
	const y = pass({
		target: full,
		index: 6,
		source: x,
		uniforms: { blurSize: blur },
	});
	const wave = graph.stage({
		...half,
		// The unused wave helper shadows the clock uniform with a scalar parameter.
		source: fragment({
			bytes: shaders[7],
			replace: { iTime: "qClock.x" },
		}).replace(/vec2\s+getWaveUV\s*\([^{}]*\)\s*\{[^{}]*\}/, ""),
		inputs: { inputImageTexture: y },
		uniforms: { u_ScreenParams: screenParams(half) },
		clock: (frame) => [seekSeconds(frame)],
	});
	return { inner, wave };
}

function feedback(plan: Plan) {
	const {
		settings,
		graph,
		shaders,
		half,
		width,
		height,
		maskWidth,
		maskHeight,
	} = plan;
	const { wave, inner } = silhouette(plan);
	let center = [0.5, 0.5];
	const radial = graph.stage({
		...half,
		source: fragment({
			bytes: shaders[8],
			replace: { mattingCenter: "qClock.xy" },
		}),
		inputs: { inputImageTexture: wave },
		uniforms: { u_ScreenParams: screenParams(half) },
		clock: () => center,
	});
	const size = settings.rainbow ? { width, height } : half;
	const params = screenParams(size);
	const seed = ({ time }: FrameTime) => [Number(time === 0)];
	const previous = ({ index, cache }: { index: number; cache: number }) =>
		graph.stage({
			...size,
			source: fragment({
				bytes: shaders[index],
				replace: { flag: "qClock.x" },
			}),
			inputs: {},
			history: { inputImageTexture: { cache, age: 1 } },
			uniforms: {},
			clock: seed,
		});
	const noise = graph.stage({
		...size,
		source: fragment({ bytes: shaders[10], replace: { iTime: "qClock.x" } }),
		inputs: { inputImageTexture: previous({ index: 9, cache: 0 }) },
		uniforms: { u_ScreenParams: params },
		clock: (f) => [seekSeconds(f)],
	});
	const echoes = graph.stage({
		...size,
		source: fragment({
			bytes: shaders[12],
			replace: { mattingCenter: "qClock.xy", flag: "qClock.z" },
		}),
		inputs: {
			oriImageTexture: radial,
			uvImageTexture: noise,
			inputImageTexture: previous({ index: 11, cache: 1 }),
		},
		uniforms: {
			u_ScreenParams: params,
			rotAngle: settings.angle,
			mydis: settings.distance,
		},
		clock: (f) => [...center, ...seed(f)],
	});
	const rainbow = settings.rainbow;
	const output = graph.stage({
		source: ribbonFragment({
			bytes: shaders[13],
			replace: { ins: "qClock.x" },
		}),
		inputs: {
			inputImageTexture: echoes,
			oriImageTexture: 0,
			mattingTex: rainbow ? -1 : inner,
			orimattingTex: -1,
			_MainTex: rainbow ? -3 : -2,
		},
		uniforms: {
			u_ScreenParams: screenParams({ width, height }),
			sucaiSize: settings.scale,
			sucaiAlpha: settings.background,
			alpha: settings.intensity,
			normalIns: 0,
			screenIns: 1.7,
		},
		clock: (f) => [ribbonEnvelope(f)],
	});
	return {
		output,
		history: [noise, echoes].map((source) => ({ source, depth: 1, stride: 1 })),
		update: ({ bytes }: { bytes: Uint8Array }) => {
			center = ribbonCenter({ bytes, width: maskWidth, height: maskHeight });
		},
	};
}

export function ribbonEnvelope({
	seconds,
	duration,
}: {
	seconds: number;
	duration: number;
}) {
	const t = seekSeconds({ seconds });
	return Math.min(1, Math.max(0, Math.min(t, Math.max(2.8, duration) - t)));
}

function edgeGlow({
	graph,
	settings,
	shaders,
	half,
	width,
	height,
	output,
}: Plan & { output: number }) {
	const low = {
		width: Math.max(1, Math.floor((width * 7) / 20)),
		height: Math.max(1, Math.floor((height * 7) / 20)),
	};
	const pair = ({
		source,
		index,
		step,
		resolution,
	}: {
		source: number;
		index: number;
		step: number;
		resolution: Size;
	}) => {
		let texture = source;
		for (const axis of [0, 1]) {
			texture = graph.stage({
				...low,
				source: fragment({ bytes: shaders[index + axis] }),
				inputs: { inputImageTexture: texture },
				uniforms: {
					imageWidth: resolution.width,
					imageHeight: resolution.height,
					blurStep: axis === 0 ? [step, 0] : [0, step],
				},
			});
		}
		return texture;
	};
	const glow = graph.stage({
		source: fragment({ bytes: shaders[16] }),
		inputs: {
			inputImageTexture: output,
			blurTexture: pair({
				source: output,
				index: 14,
				step: 2,
				resolution: half,
			}),
		},
		uniforms: { intensity: settings.gain },
	});
	const result = graph.stage({
		source: fragment({ bytes: shaders[19], replace: { ins: "qClock.x" } }),
		inputs: {
			inputImageTexture: output,
			maskTexture: pair({ source: glow, index: 17, step: 1, resolution: low }),
		},
		uniforms: {},
		clock: (frame) => [ribbonEnvelope(frame)],
	});
	graph.stage({
		source: fragment({ bytes: shaders[20] }),
		inputs: { u_InputTex: output, u_OutputTex: result },
		uniforms: {},
	});
}
export function ribbonFrame({
	frameRate,
	profile,
	rate,
	seconds,
}: Pick<Ribbon, "profile" | "frameRate"> & { rate: number; seconds: number }) {
	const clip = profile.clips[0];
	const fps = (16 / 30) * clip.fps * rate;
	const target = ({ time }: { time: number }) => {
		const position = (Math.round(time * 1e6) / 1e6) * fps;
		// The shorter star clip presents the preceding sample at a shared boundary.
		return Math.max(
			0,
			profile.layout === "rainbow"
				? Math.ceil(position) - 1
				: Math.floor(position)
		);
	};
	const sample = target({ time: seconds });
	const offset = sample % clip.frames;
	if (offset === 0) return 0;
	const start = sample - offset;
	if (start === 0) return offset - 1;
	// Priming follows the first presentation of each lap, even on a direct seek.
	const boundary = Math.floor((start * frameRate) / fps);
	const before = target({ time: boundary / frameRate });
	const first =
		before >= start ? before : target({ time: (boundary + 1) / frameRate });
	return offset - Number(first !== start);
}
export function ribbonGraph(options: Ribbon) {
	const { width, height, profile } = options;
	const settings = ribbonSettings(options);
	const graph = layerGraph({ width, height });
	const half = {
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
	};
	const plan = { ...options, graph, half, settings };
	const { output, history, update } = feedback(plan);
	edgeGlow({ ...plan, output });
	return {
		...withFeedback({ graph, history }),
		update,
		indices: ({ seconds }: { seconds: number }) => [
			ribbonFrame({
				profile,
				frameRate: options.frameRate,
				rate: settings.rate,
				seconds,
			}),
		],
	};
}
