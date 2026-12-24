import type { LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

export function gradeLayer({
	graph,
	width,
	height,
	layer,
	materials: [map, adjust, brilliance],
	lut,
	curves: [pLut1, pLut2, nLut1, nLut2],
	parameters,
	strength,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	layer: number;
	materials: readonly Buffer[];
	lut: number;
	curves: readonly [number, number, number, number];
	parameters: Record<string, number>;
	strength: number;
}) {
	// The 17-level lookup is rasterized at canvas size even below 289px.
	const grade = graph.stage({
		source: fragment({ bytes: map }),
		inputs: { combineLut: lut },
		uniforms: parameters,
	});
	const adjusted = graph.stage({
		source: fragment({ bytes: adjust }),
		inputs: { inputImage: layer, lut: grade },
		uniforms: {
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			intensitySharp: 0,
		},
	});
	return graph.stage({
		source: fragment({ bytes: brilliance }),
		inputs: { pLut1, pLut2, nLut1, nLut2, inputImageTexture: adjusted },
		uniforms: { ins: strength },
	});
}
