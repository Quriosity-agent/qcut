import {
	contourStamps,
	stampStream,
	type StrokeOptions,
} from "./contour-sprites.js";
import { sourceOverStage } from "./source-composite.js";
import { layerGraph } from "./layer-composition.js";
import { createContourReader } from "./matte-contours.js";
import { fragment } from "./seek-graph.js";

export function chantClock({
	seconds,
	number,
	speed,
}: {
	seconds: number;
	number: number;
	speed: number;
}) {
	const total = 1 + Math.floor(50 * number);
	// The scene starts 200 ms into the stamp cycle and reveals a glyph strictly after its boundary.
	const time = Math.round(seconds * 1e6) / 1e6 + 0.2;
	// Keep Lua clock precision through the contour lookup. Rounding speed to float
	// before multiplying by elapsed time moves stamps across integer sample boundaries.
	const head = (time * (0.5 + 1.5 * speed)) / 5;
	return {
		count: Math.min(total, Math.max(0, Math.ceil(head * total) - 1)),
		positionAt: ({ length, index }: { length: number; index: number }) =>
			time * ((100 * (0.5 + 1.5 * speed) * length) / 500) -
			index * (length / total) +
			length * 1.6,
	};
}

export function chantGraph({
	width,
	height,
	maskWidth,
	maskHeight,
	values,
	shaders,
}: StrokeOptions) {
	const [number = 0.5, size = 0.33, speed = 0.33] = values;
	const graph = layerGraph({ width, height });
	const reader = createContourReader({ width: maskWidth, height: maskHeight });
	const data = stampStream({
		capacity: 51,
		plates: 0,
		tile: "vUv.x=(float(sprite%3)+coord.x)*.3333;",
	});
	const ratio = width / height;
	let count = 0;
	const letters = graph.stage({
		geometry: data.geometry,
		vertex: data.vertex,
		depthClear: "particles",
		source: fragment({ bytes: shaders[0] }).replace(
			"varying vec4 screenPos;",
			"in vec4 screenPos;"
		),
		inputs: { oriimg: 0, mask: -1, positions: -2, sucaiText: -3 },
		uniforms: { alphaFactor: 1 },
		clock: () => [count, 0, 0.2 * (0.5 + 1.5 * size), ratio],
	});
	graph.stage(sourceOverStage({ layer: letters }));
	return {
		...graph,
		data,
		update({ bytes, seconds }: { bytes: Uint8Array; seconds: number }) {
			count = contourStamps({
				contour: reader({ bytes })[0],
				maskWidth,
				maskHeight,
				slots: data.slots,
				ratio,
				divisor: 50,
				...chantClock({ seconds, number, speed }),
			});
		},
	};
}
