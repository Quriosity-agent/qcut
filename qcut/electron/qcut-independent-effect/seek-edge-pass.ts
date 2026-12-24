import type { LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
export function blurPair({
	graph,
	width,
	height,
	blur,
	input,
	scale,
	count,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	blur: Buffer;
	input: number;
	scale: number;
	count: number;
}) {
	let texture = input;
	for (const angle of [0, 90]) {
		const ratio = angle === 0 ? 0.5 : scale;
		const size = {
			width: Math.max(1, Math.floor(width * ratio)),
			height: Math.max(1, Math.floor(height * ratio)),
		};
		texture = graph.stage({
			...size,
			source: fragment({ bytes: blur }),
			inputs: { u_InputTex: texture },
			uniforms: {
				u_Angle: angle,
				u_Steps: 1,
				GLOWSAMPLE: count,
				u_ScreenParams: screenParams(size),
			},
		});
	}
	return texture;
}
export function screenParams({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	return [width, height, 1 + 1 / width, 1 + 1 / height];
}
export function edgeSharpen({
	graph,
	width,
	height,
	materials,
	layer,
	samples,
	quantity,
	corner,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	materials: readonly Buffer[];
	layer: number;
	samples: number;
	quantity: number;
	corner?: { image: number; amount: number };
}) {
	const [edge, blur, finish] = materials;
	const mapSize = corner
		? {
				width: Math.max(1, Math.floor(width * 0.7)),
				height: Math.max(1, Math.floor(height * 0.7)),
			}
		: { width, height };
	const edgeMap = graph.stage({
		...mapSize,
		source: fragment({ bytes: edge }),
		inputs: { inputImageTexture: layer },
		uniforms: {
			u_ScreenParams: screenParams(mapSize),
			brightness: 1,
			grayColor: 1,
			upperLimit: 0,
			lowerLimit: 0,
		},
	});
	const pair = { graph, width, height, blur };
	const edgeTex = blurPair({
		...pair,
		input: edgeMap,
		scale: corner ? 0.5 : 0.3,
		count: 30,
	});
	const blurTex = blurPair({
		...pair,
		input: layer,
		scale: 0.5,
		count: samples,
	});
	return graph.stage({
		source: fragment({ bytes: finish }),
		inputs: {
			edgeTex,
			blurTex,
			u_albedo: layer,
			...(corner ? { darkCornerTex: corner.image } : {}),
		},
		uniforms: {
			quantity,
			...(corner ? { darkCornerAlpha: corner.amount } : {}),
		},
	});
}
