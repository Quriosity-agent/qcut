import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { pairedShaders } from "./layer-vertex.js";
import { silhouetteBounds } from "./portrait-bounds.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

export function depthSweepClock({
	speed,
	luminance,
	readMask,
}: {
	speed: number;
	luminance: number;
	readMask: () => SkinMaskFrame;
}) {
	const rate = 0.08 + 0.52 * speed;
	return ({ seconds }: Pick<FrameTime, "seconds">) => {
		const time = seconds * rate;
		const gain = luminance * Math.max(0, Math.min(1, 2 - time));
		// The foreground sweep finishes before the depth sweep begins.
		const bounds = silhouetteBounds(readMask());
		if (!bounds || (!bounds.width && !bounds.height))
			return [gain, time, time, 0];
		return [gain, Math.max(0, time - 0.5) * 4, time * 2, 1];
	};
}

export function portraitDepthGraph({
	width,
	height,
	values,
	shaders,
	readMask,
}: {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	readMask: () => SkinMaskFrame;
}) {
	if (shaders.length !== 12)
		throw new Error("Incomplete depth sweep material.");
	const [
		vertical,
		merge,
		horizontal,
		extract,
		foreground,
		depth,
		rays,
		grade,
		edge,
		combine,
		mono,
		edgeVertex,
	] = shaders;
	const [
		speed = 0.6,
		rotation = 0.9,
		filter = 0.1,
		intensity = 0.3,
		luminance = 0.7,
	] = values;
	const graph = layerGraph({ width, height });
	const rate = depthSweepClock({ speed, luminance, readMask });
	let state: number[] = [];
	const resolution = {
		inputWidth: Math.floor((width / Math.min(width, height)) * 720),
		inputHeight: Math.floor((height / Math.min(width, height)) * 720),
	};
	const half = {
		width: Math.floor(resolution.inputWidth / 2),
		height: Math.floor(resolution.inputHeight / 2),
	};
	const highlights = graph.stage({
		source: fragment({ bytes: extract }),
		inputs: { u_albedo: 0 },
		uniforms: { threshold1: 0.609, threshold2: 0.5 },
	});
	const streak = fragment({ bytes: rays });
	function beam({
		input,
		density,
		samples,
		decay,
		ins,
		reduced = false,
	}: {
		input: number;
		density: number;
		samples: number;
		decay: number;
		ins: number;
		reduced?: boolean;
	}) {
		return graph.stage({
			...(reduced ? half : {}),
			source: streak,
			inputs: { u_albedo: input },
			uniforms: {
				...resolution,
				density,
				samples,
				angleVal: 4.419,
				R: 1,
				G: 1,
				B: 1,
				decay,
				ins,
			},
		});
	}
	const wide = beam({
		input: highlights,
		density: 0.5,
		samples: 2,
		decay: 0.65,
		ins: 64,
		reduced: true,
	});
	const narrow = beam({
		input: wide,
		density: 0.1,
		samples: 1,
		decay: 0.95,
		ins: 48,
	});
	const bloom = graph.stage({
		...half,
		source: fragment({ bytes: combine }),
		inputs: { inputImageTexture: narrow, inputImageTexture1: highlights },
		uniforms: {},
	});
	const outline = graph.stage({
		...pairedShaders({ vertex: edgeVertex, fragment: edge }),
		inputs: { srcTex: 0 },
		uniforms: { u_ScreenParams: screenParams({ width, height }) },
	});
	const x = fragment({ bytes: horizontal });
	const y = fragment({ bytes: vertical });
	function soften({
		input,
		blurSize,
		intensity,
	}: {
		input: number;
		blurSize: number;
		intensity: number;
	}) {
		const pass = graph.stage({
			...half,
			source: x,
			inputs: { inputImageTexture: input },
			uniforms: { ...resolution, blurSize },
		});
		return graph.stage({
			source: y,
			inputs: { inputImageTexture: pass },
			uniforms: { ...resolution, blurSize, intensity },
		});
	}
	const soft = soften({ input: outline, blurSize: 4, intensity: 0 });
	const blurred = soften({ input: bloom, blurSize: 5, intensity: 1 });
	const graded = graph.stage({
		source: fragment({ bytes: grade }),
		inputs: { inputImageTexture: 0, inputImageTexture2: -3 },
		uniforms: { uniAlpha: filter },
	});
	const color = graph.stage({
		source: fragment({ bytes: merge, replace: { intensity: "qClock.x" } }),
		inputs: {
			combTex: bloom,
			srcTex: graded,
			blurTex: blurred,
			softlightTex: soft,
		},
		uniforms: { combIntensity: 0.55, blurIntensity: 1 },
		clock: (stamp) => {
			state = rate(stamp);
			return state;
		},
	});
	const black = graph.stage({
		source: fragment({ bytes: mono }),
		inputs: { inputTexture: 0, filterTexture: -4 },
		uniforms: {},
	});
	const grades = { filterTex: color, filterBlackTex: black };
	const mixed = graph.stage({
		source: fragment({ bytes: depth, replace: { timePass: "qClock.y" } }),
		inputs: { ...grades, depthTex: -2 },
		uniforms: { rotateValue: rotation, edgeIns: intensity },
		clock: () => state,
	});
	graph.stage({
		source: fragment({
			bytes: foreground,
			replace: { timePass: "qClock.z", ifPerson: "qClock.w" },
		}),
		inputs: { ...grades, inputTexture: mixed, mattingTex: -1 },
		uniforms: { rotateVal: rotation, edgeIns: intensity },
		clock: () => state,
	});
	return graph;
}
