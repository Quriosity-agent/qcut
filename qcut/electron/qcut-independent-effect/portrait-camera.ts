import { seekSeconds } from "./effect-clock.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { portraitReversalGraph } from "./portrait-reversal.js";
import { portraitDefocusGraph } from "./portrait-defocus.js";
import { fragment } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";
import type { PORTRAIT_CAMERAS } from "./portrait-camera-presets.js";

interface CameraOptions {
	width: number;
	height: number;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
	frameRate: number;
	profile: (typeof PORTRAIT_CAMERAS)[number];
}

// The controller advances by two corners per draw, starting after the setup draw.
const directions = [
	[1, -1],
	[-1, -1],
	[1, 1],
	[0, 0],
	[-1, 1],
] as const;
export function slideMotion({
	width,
	height,
	values,
	frameRate,
}: Pick<CameraOptions, "width" | "height" | "values" | "frameRate">) {
	const [speed = 0.5, angle = 0.5] = values;
	const rate = 0.5 + speed;
	const theta = (angle * 2 - 1) * Math.PI;
	const dx = Math.cos(theta),
		dy = Math.sin(theta);
	const horizontal = Math.abs(dx) * height >= Math.abs(dy) * width;
	const slope = horizontal
		? (dy * width) / (dx * height)
		: (dx * height) / (dy * width);
	const travel = 3 * Math.sign(horizontal ? dx : dy);
	const scale = Math.min(width, height) / 1080;
	const velocity = ({ seconds }: FrameTime) =>
		1 - ((rate * seekSeconds({ seconds })) % 1);
	return {
		horizontal,
		slope,
		position: (frame: FrameTime) => {
			const shift = travel * (1 - velocity(frame) ** 4);
			return horizontal ? [shift, shift * slope] : [shift * slope, shift];
		},
		blur: (frame: FrameTime) => {
			const step = 40 * scale * velocity(frame) ** 3;
			return [(dx * step) / width, (dy * step) / height];
		},
		lens: (frame: FrameTime) => [0.3 * velocity(frame) ** 3],
		offset: (frame: FrameTime) => {
			const t = velocity(frame);
			if (Math.min(t, 1 - t) >= 0.1 * rate) return [0, 0];
			const [x, y] =
				directions[Math.round(frame.seconds * frameRate) % directions.length];
			return [0.008 * x, 0.008 * y];
		},
	};
}

function slideGraph(options: CameraOptions) {
	const { width, height, shaders } = options;
	const motion = slideMotion(options);
	const [wide, tall, blur, crop, radial, split, lens, blend] = shaders;
	const graph = layerGraph({ width, height });
	let layer = graph.stage({
		inputs: { u_tex: 0 },
		uniforms: motion.horizontal
			? { u_dy: motion.slope }
			: { u_dx: motion.slope },
		source: fragment({ bytes: motion.horizontal ? wide : tall }).replace(
			"#define v_uv vUv",
			"#define v_uv ((vUv-.5)*1.25+.5-qClock.xy)"
		),
		clock: motion.position,
	});
	// Four radii share a nine-tap kernel. The intermediate buffers extend past the crop.
	const kernel = fragment({ bytes: blur })
		.replace(/varying\s+vec2\s+v_uv\[8\];/, "")
		.replace("v_uv[i * 2 + 0]", "vUv + qClock.xy * float(i+1)")
		.replace("v_uv[i * 2 + 1]", "vUv - qClock.xy * float(i+1)");
	for (const step of [1, 0.5, 0.25, 0.125]) {
		layer = graph.stage({
			width: Math.max(1, Math.floor(width * 1.25)),
			height: Math.max(1, Math.floor(height * 1.25)),
			inputs: { u_tex: layer },
			uniforms: {},
			source: kernel,
			clock: (frame) => motion.blur(frame).map((v) => step * v),
		});
	}
	const cropped = graph.stage({
		inputs: { u_src: layer },
		uniforms: { u_opacity: 1 },
		source: fragment({ bytes: crop }).replace(
			"#define v_uv vUv",
			"#define v_uv ((vUv-.5)/1.25+.5)"
		),
	});
	const soft = graph.stage({
		inputs: { inputImageTexture: cropped },
		uniforms: {
			inputWidth: Math.trunc((width * 1080) / Math.min(width, height)),
			blurSize: 0.25,
			len: 10,
		},
		source: fragment({ bytes: radial }),
	});
	const shifted = graph.stage({
		inputs: { TexBlur: soft },
		uniforms: { offset: 0.016, rMix: 0.099, gMix: 0.349, bMix: 1 },
		source: fragment({ bytes: split }),
	});
	const background = graph.stage({
		inputs: { u_albedo: shifted },
		uniforms: {
			u_ScreenParams: screenParams({ width, height }),
			out_size: 20,
			centerX: 0,
			centerY: 0,
		},
		source: fragment({ bytes: lens, replace: { strength: "qClock.x" } }),
		clock: motion.lens,
	});
	graph.stage({
		inputs: { u_base: background, u_src1: 0, u_msk1: -1 },
		uniforms: {},
		source: fragment({ bytes: blend, replace: { direction: "qClock.xy" } }),
		clock: motion.offset,
	});
	return graph;
}

export function portraitCameraGraph(options: CameraOptions) {
	if (options.profile.layout === "defocus")
		return portraitDefocusGraph(options);
	if (options.profile.layout === "reversal")
		return portraitReversalGraph(options);
	return slideGraph(options);
}
