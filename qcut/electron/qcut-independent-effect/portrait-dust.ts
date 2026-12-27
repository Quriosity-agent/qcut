import { subpixelPoints } from "./procedural-points.js";
import { screenParams } from "./seek-edge-pass.js";
import {
	layerGraph,
	type FrameTime,
	type LayerGraph,
} from "./layer-composition.js";
import { layerNumberTracks } from "./layer-number-tracks.js";
import { silhouetteBounds } from "./portrait-bounds.js";
import { fragment } from "./seek-graph.js";
import { gaussianPass } from "./layer-blur.js";
import { deepGlow } from "./layer-footage-glow.js";
import { portraitCutout } from "./portrait-cutout.js";
import { eraseForeground, eraserResolution } from "./portrait-eraser.js";
import type { ShadowOptions } from "./portrait-shadow-motion.js";
type DustOptions = ShadowOptions & { shaders: readonly Buffer[] };

export function dustMotion({
	script,
	values,
}: Pick<DustOptions, "script" | "values">) {
	if (
		values.some((value) => value !== undefined && !(value >= 0 && value <= 1))
	)
		throw new RangeError("Invalid dust controls.");
	const [distortion = 1, speed, light = 1, scale = 0, texture = 1] = values;
	const channel = layerNumberTracks({ script, speed });
	const distance = channel({ name: "LumiDust_48-effect1#progress" });
	const power = channel({ name: "LumiDeepGlow_48-effect2#exposure" });
	return {
		points: (f: FrameTime) => (distance(f) / 100) ** 0.75,
		exposure: (f: FrameTime) => power(f) * light,
		opacity: channel({ name: "LumiPortraitEraser_28-effect0#opacity" }),
		blur: channel({ name: "LumiGaussianBlur_28-effect1#blurIntensity" }),
		texture,
		size: 1 + 3 * scale,
		complexity: 4 + 4 * distortion,
	};
}

// The emitter keeps its first center even if the silhouette disappears or moves.
export function dustCenter({ readMask }: Pick<DustOptions, "readMask">) {
	let center: readonly [number, number] | undefined;
	return () => {
		if (center) return center;
		const box = silhouetteBounds(readMask());
		center = box
			? [2 * box.x + box.width - 1, 1 - 2 * box.y - box.height]
			: [0, 0];
		return center;
	};
}

function sprinkle({
	graph,
	width,
	height,
	shaders,
	layer,
	motion,
	readMask,
}: Pick<DustOptions, "width" | "height" | "shaders" | "readMask"> & {
	layer: number;
	graph: LayerGraph;
	motion: ReturnType<typeof dustMotion>;
}) {
	const size = eraserResolution({ width, height, ratio: 0.5 });
	function noise({ mask }: { mask: boolean }) {
		const scale = mask ? 1 : 1.16731517509728;
		return graph.stage({
			...size,
			source: fragment({ bytes: shaders[mask ? 14 : 15] }),
			inputs: {},
			uniforms: {
				u_Cycle: 300,
				u_ScreenParams: screenParams(size),
				u_Offset: mask ? [4.4, -1.6] : [2.4, 1.6],
				u_Scale: [scale, scale],
				u_Complexity: motion.complexity,
				u_Evolution: (mask ? 751 : 361) / 90,
				u_SubImpact: 0.6,
				u_SubScale: 56,
				u_Contrast: mask ? 0.18 : 0,
			},
		});
	}
	const { vertex, source } = subpixelPoints({
		vertex: shaders[16],
		fragment: shaders[17],
		replace: { progress: "qClock.x", centerX: "qClock.y", centerY: "qClock.z" },
	});
	const position = dustCenter({ readMask });
	const rad = Math.PI / 180;
	return graph.stage({
		vertex,
		source,
		pointCount: width * height,
		inputs: {
			inputTex: layer,
			noiseTex: noise({ mask: false }),
			maskNoiseTex: noise({ mask: true }),
			mask_image: 0,
		},
		uniforms: {
			u_ScreenParams: screenParams({ width, height }),
			dustNum: 1,
			distorIns: 5,
			maskType: 0,
			noiseFeather: 1,
			startSize: 1,
			endSize: 2.7,
			endRotX: 22 * rad,
			endRotY: 24 * rad,
			endRotZ: -5 * rad,
			u_Size: motion.size,
		},
		clock: (frame) => [motion.points(frame), ...position()],
	});
}

export function portraitDust(options: DustOptions) {
	const { width, height, shaders, readMask } = options;
	if (shaders.length !== 25) throw new Error("Incomplete particle materials.");
	const graph = layerGraph({ width, height });
	const motion = dustMotion(options);
	const layer = portraitCutout({ graph, width, height, bytes: shaders[13] });
	const points = sprinkle({ ...options, graph, layer, motion });
	const foreground = deepGlow({
		graph,
		width,
		height,
		layer: points,
		stages: shaders.slice(18, 23),
		radius: 410,
		exposure: motion.exposure,
	});
	const erased = eraseForeground({
		...options,
		graph,
		quality: 0.5,
		stretch: 1,
		removal: {
			texture: motion.texture,
			opacity: motion.opacity,
			hasMatte: () => readMask().bytes.some(Boolean),
		},
	});
	const background = gaussianPass({
		graph,
		width,
		height,
		layer: erased,
		strength: motion.blur,
		maximum: 100,
		x: shaders[23],
		y: shaders[24],
	});
	const composite = graph.blend({ background, foreground });
	graph.blend({ background: 0, foreground: composite });
	return graph;
}
