import type { LayerGraph, FrameTime } from "./layer-composition.js";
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
	adjustment,
	strength,
	lutSize,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	layer: number;
	materials: readonly Buffer[];
	lut: number;
	curves: readonly [number, number, number, number];
	parameters: Record<string, number>;
	adjustment?: (f: FrameTime) => readonly [number, number];
	strength: number;
	lutSize?: { width: number; height: number };
}) {
	// Older layer materials rasterize the lookup at canvas size even below 289px.
	const grade = graph.stage({
		...lutSize,
		source: fragment({
			bytes: map,
			replace: adjustment
				? { intensityBrightness: "qClock.x", intensitySaturation: "qClock.y" }
				: {},
		}),
		...(adjustment ? { clock: adjustment } : {}),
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
