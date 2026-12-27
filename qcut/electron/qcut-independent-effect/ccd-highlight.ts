import type { LayerGraph } from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

export function ccdHighlights({
	graph,
	width,
	height,
	layer,
	original,
	shaders,
	luminance,
	size,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	layer: number;
	original: number;
	shaders: Buffer[];
	luminance: number;
	size: number;
}) {
	const [threshold, x, y, split, streak, merge, bloomX, bloomY, composite] =
		shaders.map((bytes) => fragment({ bytes }));
	const target = {
		width: Math.max(1, Math.trunc(width * 0.3)),
		height: Math.max(1, Math.trunc(height * 0.3)),
	};
	const u_ScreenParams = screenParams(target);

	function soften({
		input,
		axes,
		blurSize,
	}: {
		input: number;
		axes: string[];
		blurSize: number;
	}) {
		for (const source of axes) {
			input = graph.stage({
				...target,
				source,
				inputs: { inputImageTexture: input },
				uniforms: { u_ScreenParams, blurSize },
			});
		}
		return input;
	}

	// The bright pass taps the graded frame before the diffuse edge layer.
	const bright = graph.stage({
		...target,
		source: threshold,
		inputs: { inputImageTexture: original },
		uniforms: { treshold1: 1 - luminance * 0.25, treshold2: 0.8 },
	});
	const lights = soften({ input: bright, axes: [x, y], blurSize: size });
	function ray({ blurVec }: { blurVec: number[] }) {
		const uniforms = { u_ScreenParams, blurVec, lightDis: 0.5 + 0.9 * size };
		const first = graph.stage({
			...target,
			source: split,
			inputs: { inputImageTexture: lights },
			uniforms: {
				...uniforms,
				blurSize: 20,
				colIns: luminance * 0.75,
				hueShift: 0.9,
			},
		});
		return graph.stage({
			...target,
			source: streak,
			inputs: { inputImageTexture: first },
			uniforms: { ...uniforms, blurSize: 20 / 14 },
		});
	}
	const rays = {
		inputXX: ray({ blurVec: [1, 0] }),
		inputYY: ray({ blurVec: [0, 1] }),
		inputXY: ray({ blurVec: [1, 1] }),
		inputYX: ray({ blurVec: [-1, 1] }),
	};
	const combined = graph.stage({ source: merge, inputs: rays, uniforms: {} });
	const inputLight = soften({
		input: combined,
		axes: [bloomX, bloomY],
		blurSize: 1.5,
	});
	return graph.stage({
		source: composite,
		inputs: { ...rays, inputLight, oriTex: layer },
		uniforms: { lightIns: 1 + 0.5 * luminance },
	});
}
