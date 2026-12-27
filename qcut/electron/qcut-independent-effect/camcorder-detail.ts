import type { LayerGraph } from "./layer-composition.js";
import { pairedShaders } from "./layer-vertex.js";
import { fragment, type Stage } from "./seek-graph.js";

interface Size {
	width: number;
	height: number;
}

interface EdgePlan {
	graph: LayerGraph;
	layer: number;
	blur: Buffer;
	blurVertex: Buffer;
}

const edgeTarget = { width: 429, height: 762 };
const dx = 0.00277778;
const dy = 0.00138889;

export function camcorderDiffusion({
	graph,
	layer,
	blur,
	blurVertex,
	radius,
}: EdgePlan & { radius: number }) {
	const shaders = pairedShaders({ fragment: blur, vertex: blurVertex });
	for (const range of [radius, radius / 2]) {
		for (const horizontal of [true, false]) {
			layer = graph.stage({
				...edgeTarget,
				...shaders,
				inputs: { inputImageTexture: layer },
				uniforms: {
					recScreenWidth: horizontal ? dx : 0,
					recScreenHight: horizontal ? 0 : dy,
					blurRange: range,
				},
			});
		}
	}
	return layer;
}

export function camcorderEdge({
	graph,
	layer,
	edge,
	edgeVertex,
	...blur
}: EdgePlan & { edge: Buffer; edgeVertex: Buffer }) {
	// The edge camera stays in portrait orientation for every input aspect.
	const map = graph.stage({
		...edgeTarget,
		...pairedShaders({ fragment: edge, vertex: edgeVertex }),
		inputs: { inputImageTexture: layer },
		uniforms: { edgeRange: 1.8, recScreenHight: dy, recScreenWidth: dx },
	});
	return camcorderDiffusion({ graph, layer: map, ...blur, radius: 2 });
}

export function camcorderDetail({
	graph,
	layer,
	blur,
	finish,
	target,
	grid = target,
	detailGrid = grid,
	finishGrid = grid,
	radii = [1, 1, 2, 2],
	sharpness,
	inputs,
	uniforms,
	recover,
}: {
	graph: LayerGraph;
	layer: number;
	blur: Buffer;
	finish: Buffer;
	target: Size;
	grid?: Size;
	detailGrid?: Size;
	finishGrid?: Size;
	radii?: [number, number, number, number];
	sharpness: number;
	inputs?: Stage["inputs"];
	uniforms?: Stage["uniforms"];
	recover?: (layers: { original: number; softened: number }) => number;
}) {
	const source = fragment({ bytes: blur });
	function pass({ input, index }: { input: number; index: number }) {
		const size = index < 2 ? grid : detailGrid;
		return graph.stage({
			...target,
			source,
			inputs: { inputImageTexture: input },
			uniforms: {
				imageWidth: size.width,
				imageHeight: size.height,
				blurRadius: radii[index],
				blurStep: index % 2 ? [0, 1] : [1, 0],
			},
		});
	}
	const softened = pass({ input: layer, index: 0 });
	const horizontal = recover?.({ original: layer, softened }) ?? softened;
	const firstBlurTexture = pass({ input: horizontal, index: 1 });
	const detail = pass({ input: firstBlurTexture, index: 2 });
	return graph.stage({
		source: fragment({ bytes: finish }),
		inputs: { inputImageTexture: detail, firstBlurTexture, ...inputs },
		uniforms: {
			imageWidth: finishGrid.width,
			imageHeight: finishGrid.height,
			blurRadius: radii[3],
			blurStep: [0, 1],
			sharpness,
			...uniforms,
		},
	});
}
