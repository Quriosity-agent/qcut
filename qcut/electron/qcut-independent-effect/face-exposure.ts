import { cameraClock } from "./camera-flash-motion.js";
import { exposureMotion } from "./face-camera-time.js";
import type { LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

import { protectFace } from "./face-camera-mask.js";

export function faceExposureGraph({
	graph,
	shaders,
	coverage,
	width,
	height,
	values,
}: {
	graph: LayerGraph;
	shaders: readonly Buffer[];
	coverage: number;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
}) {
	if (shaders.length !== 10)
		throw new Error("Incomplete zoom exposure material.");
	const [, lens, lut, blurX, blurY, edge, lightX, lightY, dodge, soft] =
		shaders;
	const at = cameraClock({
		evaluate: ({ seconds }) => exposureMotion({ values, seconds }),
	});
	const zoom = graph.stage({
		source: protectFace({
			source: fragment({ bytes: lens, replace: { blurRatio: "qClock.x" } }),
		}),
		inputs: { inputTexture: 0, maskTex: coverage },
		uniforms: { width, height },
		clock: (f) => [at(f).zoom],
	});
	const graded = graph.stage({
		source: fragment({ bytes: lut, replace: { u_intensity: "qClock.x" } }),
		inputs: { u_src: zoom, u_lut: -4 },
		uniforms: {},
		clock: (f) => [at(f).grade],
	});
	const down = {
		width: Math.max(1, Math.trunc(width / 2)),
		height: Math.max(1, Math.trunc(height / 2)),
	};
	function pair({
		input,
		materials,
		step,
		scale,
	}: {
		input: number;
		materials: Buffer[];
		step: number;
		scale: number;
	}) {
		let layer = input;
		for (const [axis, bytes] of materials.entries()) {
			layer = graph.stage({
				...down,
				source: fragment({ bytes }),
				inputs: { inputImageTexture: layer },
				uniforms: {
					imageWidth: Math.max(1, Math.trunc(width * scale)),
					imageHeight: Math.max(1, Math.trunc(height * scale)),
					blurStep: axis === 0 ? [step, 0] : [0, step],
				},
			});
		}
		return layer;
	}
	const blurred = pair({
		input: graded,
		materials: [blurX, blurY],
		step: 2,
		scale: 0.5,
	});
	const edges = graph.stage({
		...down,
		source: fragment({ bytes: edge, replace: { intensity: "qClock.x" } }),
		inputs: { inputImageTexture: graded, blurTexture: blurred },
		uniforms: {},
		clock: (f) => [at(f).light],
	});
	const glow = pair({
		input: edges,
		materials: [lightX, lightY],
		step: 1,
		scale: 0.35,
	});
	const lit = graph.stage({
		source: fragment({ bytes: dodge }),
		inputs: { inputImageTexture: graded, maskTexture: glow },
		uniforms: {},
	});
	const design = 720 / Math.min(width, height);
	graph.stage({
		source: protectFace({
			source: fragment({ bytes: soft }).replace(
				"T * FACE_INTENSITY, T,",
				"qClock.x * FACE_INTENSITY, qClock.x,"
			),
		}),
		inputs: { inputImageTexture: lit, maskTex: coverage },
		uniforms: {
			radius: exposureMotion({ values, seconds: 0 }).radius,
			inputWidth: width * design,
			inputHeight: height * design,
			blurStep: 1,
		},
		clock: (f) => [at(f).threshold],
	});
}
