import { blurSize } from "./layer-blur.js";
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
	sensor?: Size;
}

function edgeLayout({ sensor }: { sensor?: Size }) {
	// Older cameras keep a fixed portrait target even in landscape.
	if (!sensor)
		return {
			target: { width: 429, height: 762 },
			dx: 0.00277778,
			dy: 0.00138889,
			sampler: "inputImageTexture",
			edgeRange: 1.8,
		};
	return {
		target: blurSize({ ...sensor, scale: 0.5 }),
		dx: 2 / sensor.width,
		dy: 2 / sensor.height,
		sampler: "srcTex",
		edgeRange: 1,
	};
}

function camcorderDiffusion({
	sensor,
	graph,
	layer,
	blur,
	blurVertex,
	radius,
}: EdgePlan & { radius: number }) {
	const { target, dx, dy, sampler } = edgeLayout({ sensor });
	const shaders = pairedShaders({ fragment: blur, vertex: blurVertex });
	for (const range of [radius, radius / 2]) {
		for (const horizontal of [true, false]) {
			layer = graph.stage({
				...target,
				...shaders,
				inputs: { [sampler]: layer },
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
	const { target, dx, dy, sampler, edgeRange } = edgeLayout(blur);
	const map = graph.stage({
		...target,
		...pairedShaders({ fragment: edge, vertex: edgeVertex }),
		inputs: { [sampler]: layer },
		uniforms: { edgeRange, recScreenHight: dy, recScreenWidth: dx },
	});
	return camcorderDiffusion({ graph, layer: map, ...blur, radius: 2 });
}

export function camcorderTarget({ width, height }: Size) {
	const long = Math.max(width, height);
	const zoom = long > 1000 ? 0.484 : 440 / long;
	return {
		width: Math.max(1, Math.trunc(width * zoom)),
		height: Math.max(1, Math.trunc(height * zoom)),
	};
}

export function camcorderDetail({
	graph,
	layer,
	blur,
	detailBlur,
	finish,
	target,
	grid = target,
	detailGrid = grid,
	finishGrid = grid,
	radii = [1, 1, 2, 2],
	sharpness,
	blurStrength,
	inputs,
	uniforms,
	recover,
}: {
	graph: LayerGraph;
	layer: number;
	blur: Buffer;
	detailBlur?: Buffer;
	finish: Buffer;
	target: Size;
	grid?: Size;
	detailGrid?: Size;
	finishGrid?: Size;
	radii?: [number, number, number, number];
	sharpness: number;
	blurStrength?: number;
	inputs?: Stage["inputs"];
	uniforms?: Stage["uniforms"];
	recover?: (layers: { original: number; softened: number }) => number;
}) {
	const source = fragment({ bytes: blur });
	const strength: Stage["uniforms"] =
		blurStrength === undefined ? {} : { blurStrength };
	function pass({ input, index }: { input: number; index: number }) {
		const size = index < 2 ? grid : detailGrid;
		return graph.stage({
			...target,
			source:
				index === 2 && detailBlur ? fragment({ bytes: detailBlur }) : source,
			inputs: { inputImageTexture: input },
			uniforms: {
				imageWidth: size.width,
				imageHeight: size.height,
				blurRadius: radii[index],
				...strength,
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
			...strength,
			blurStep: [0, 1],
			sharpness,
			...uniforms,
		},
	});
}

export function camcorderBloom({
	graph,
	shaders,
	layer,
	sensor,
	soft = 1,
}: {
	graph: LayerGraph;
	shaders: readonly Buffer[];
	layer: number;
	sensor?: Size;
	soft?: number;
}) {
	const [edge, blur, merge, finish, edgeVertex, blurVertex] = shaders;
	const edgeTex = camcorderEdge({
		sensor,
		graph,
		layer,
		edge,
		blur,
		edgeVertex,
		blurVertex,
	});
	const edgedTex = graph.stage({
		...(sensor ? edgeLayout({ sensor }).target : {}),
		source: fragment({ bytes: merge }),
		inputs: { baseTex: layer, edgeTex },
		uniforms: { edgeInt: 1.5, cutoff: 0.8, bloomInt: 4 },
	});
	const bluredTex = camcorderDiffusion({
		graph,
		layer: edgedTex,
		blur,
		blurVertex,
		sensor,
		radius: sensor ? 1.5 : 3,
	});
	return graph.stage({
		source: fragment({ bytes: finish }),
		inputs: { baseTex: layer, edgedTex, bluredTex },
		uniforms: {
			softenInt: 0.6,
			sharpenInt: sensor ? 0 : 1,
			geInt: soft,
			...(sensor ? {} : { u_alpha: 0.4 }),
		},
	});
}
