import { blurKernel } from "./layer-blur.js";
import { layerShader, type LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

interface GlowOptions {
	graph: LayerGraph;
	layer: number;
	width: number;
	height: number;
	materials: readonly Buffer[];
	threshold: number;
	exposure: number;
	quality: number;
	amount: number;
}

export function softGlow({
	graph,
	layer,
	width,
	height,
	materials,
	threshold,
	exposure,
	quality,
	amount,
}: GlowOptions) {
	const [key, x, y, blend] = materials;
	const { scale, samples } = blurKernel({ amount, quality, direction: true });
	const radius =
		(Math.max(Math.min(width, height), Math.max(width, height) / 2) * amount) /
		1000;
	const gain = exposure * Math.min(1, amount / 20) ** 2;
	const size = {
		width: Math.max(1, Math.floor(width * scale)),
		height: Math.max(1, Math.floor(height * scale)),
	};
	const highlights = graph.stage({
		source: fragment({ bytes: key }),
		inputs: { u_inputTexture: layer },
		uniforms: {
			u_thresholdLow: threshold,
			u_thresholdHigh: 1,
			u_thresholdSmooth: 0,
			u_grayScale: 0,
			u_thresholdType: 0,
		},
	});
	let image = graph.stage({
		...size,
		source: layerShader({
			body: "uniform sampler2D base;void main(){pixel=texture(base,vUv);}",
		}),
		inputs: { base: highlights },
		uniforms: {},
	});
	for (const axis of ["X", "Y"]) {
		const distance = radius / (axis === "X" ? width : height);
		image = graph.stage({
			...size,
			source: fragment({ bytes: axis === "X" ? x : y }),
			inputs: { u_inputTexture: image },
			uniforms: {
				["u_sample" + axis]: samples,
				["u_sigma" + axis]: distance / 2.5,
				["u_step" + axis]: distance / Math.max(samples, 0.00001),
				...(axis === "Y" ? { u_exposure: gain } : {}),
			},
		});
	}
	return graph.stage({
		source: fragment({ bytes: blend }),
		inputs: { u_inputTexture: layer, u_glowTexture: image },
		uniforms: { u_exposure: gain, u_glowColor: [1, 1, 1], u_displayGlow: 0 },
	});
}
