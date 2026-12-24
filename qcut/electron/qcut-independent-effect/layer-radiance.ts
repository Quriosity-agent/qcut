import { blurKernel, referenceSize, resampleBlur } from "./layer-blur.js";
import type { LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

export function radianceGlow({
	graph,
	width,
	height,
	layer,
	materials,
	threshold,
	exposure,
	amount = 50,
	angle = 0,
	erode,
	quality = 0.5,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	layer: number;
	materials: readonly Buffer[];
	threshold: number;
	exposure: number;
	amount?: number;
	angle?: number;
	erode?: { bytes: Buffer; step: number };
	quality?: number;
}) {
	const [key, ray, finish] = materials;
	const highlights = graph.stage({
		source: fragment({ bytes: key }),
		inputs: { u_inputTexture: layer, u_maskTex: 0 },
		uniforms: {
			u_useMask: 0,
			u_grayScale: 0,
			u_thresholdType: 0,
			u_thresholdLow: threshold,
			u_thresholdHigh: 1,
			u_thresholdSmooth: 0,
		},
	});
	const { scale, samples } = blurKernel({ amount, quality, direction: true });
	const { reduced, size } = resampleBlur({
		width,
		height,
		graph,
		layer: highlights,
		scale,
	});
	const light = erode
		? graph.stage({
				...size,
				source: fragment({ bytes: erode.bytes }),
				inputs: { u_inputTexture: reduced },
				uniforms: { u_stepX: erode.step / width, u_stepY: erode.step / height },
			})
		: reduced;
	const step =
		(amount * referenceSize({ width, height })) /
		1000 /
		Math.max(0.00001, samples);
	const theta = ((-angle - 90) * Math.PI) / 180;
	const glow = graph.stage({
		...size,
		source: fragment({ bytes: ray }),
		inputs: { u_inputTexture: light },
		uniforms: {
			u_ScreenParams: [
				size.width,
				size.height,
				1 + 1 / size.width,
				1 + 1 / size.height,
			],
			u_sample: samples,
			u_sigma: amount / 3000,
			u_stepX: (step * Math.cos(theta)) / width,
			u_stepY: (step * Math.sin(theta)) / height,
			u_spaceDither: 0,
			u_borderType: 0,
			u_exposure: exposure,
		},
	});
	return graph.stage({
		source: fragment({ bytes: finish }),
		inputs: {
			u_inputTexture: layer,
			u_tex1: glow,
			u_tex2: 0,
			u_tex3: 0,
			u_tex4: 0,
		},
		uniforms: {
			u_exposure: exposure,
			u_directionNum: 1,
			u_glowColor: [1, 1, 1],
			u_displayGlow: 0,
		},
	});
}
