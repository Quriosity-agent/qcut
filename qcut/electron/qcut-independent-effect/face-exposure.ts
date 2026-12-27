import { cameraEdgeGlow } from "./camera-edge-glow.js";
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
	const [, lens, lut] = shaders;
	const soft = shaders[9];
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
	const lit = cameraEdgeGlow({
		graph,
		input: graded,
		shaders: shaders.slice(3, 9),
		blurSize: down,
		edgeSize: down,
		design: { width, height },
		intensity: (frame) => at(frame).light,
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
