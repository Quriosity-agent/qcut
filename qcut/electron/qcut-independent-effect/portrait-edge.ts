import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import type { PORTRAIT_EDGES } from "./portrait-edge-presets.js";

interface EdgeOptions {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	kind: (typeof PORTRAIT_EDGES)[number]["kind"];
}

function outline({ width, height, values, shaders }: EdgeOptions) {
	const [speed = 0.67, horizontal = 1, vertical = 0.5] = values;
	const period = 2 - 1.5 * Math.fround(speed);
	const graph = layerGraph({ width, height });
	// The Sobel kernel uses the authored portrait canvas even on landscape input.
	const edges = graph.stage({
		inputs: { inputImageTexture: 0 },
		uniforms: {
			width: [0.5, 0.5],
			imageWidth: 720,
			imageHeight: 1280,
			amount: 2,
			passthrough: 0,
		},
		source: fragment({ bytes: shaders[0] }),
	});
	graph.stage({
		inputs: { inputImageTexture: 0, edgeTexture: edges, bodyMaskTexture: -1 },
		uniforms: {
			inputWidth: width,
			inputHeight: height,
			horzIntensity: horizontal * 2 - 1,
			vertIntensity: vertical * 2 - 1,
		},
		source: fragment({ bytes: shaders[1], replace: { alpha: "qClock.x" } }),
		clock: ({ seconds }) => {
			const phase = (Math.round(seconds * 1e6) / 1e6) % period;
			return [1 - Math.abs((2 * phase) / period - 1)];
		},
	});
	return graph;
}

function backdrop({ width, height, values, shaders }: EdgeOptions) {
	const [shift = 0.7, intensity = 0.85] = values;
	const distance = Math.abs(shift * 200 - 100);
	const spread = Math.ceil(Math.sqrt(distance)) || 0.5;
	const spacing = distance / spread;
	// Both intermediate images are reduced, but the offsets are in source pixels.
	const size = {
		width: Math.max(1, Math.floor(width / 2.5)),
		height: Math.max(1, Math.floor(height / 2.5)),
	};
	const graph = layerGraph({ width, height });
	const blur = graph.stage({
		...size,
		inputs: { inputImageTexture: 0 },
		uniforms: { baseTexWidth: width, GlowRange: spread, y_indez: spacing },
		source: fragment({ bytes: shaders[1] }),
	});
	const trail = graph.stage({
		...size,
		inputs: { inputImageTexture: blur, oriImageTexture: 0 },
		uniforms: {
			baseTexWidth: width,
			GlowRange: Math.ceil(spacing),
			y_indez: 1,
			alpha: intensity,
		},
		source: fragment({ bytes: shaders[2] }),
	});
	graph.stage({
		inputs: { inputImageTexture1: trail, oriTexture1: 0, mattingTexture1: -1 },
		uniforms: {},
		source: fragment({ bytes: shaders[0] }),
	});
	return graph;
}

export function portraitEdgeGraph(options: EdgeOptions) {
	const { kind, width, height, values, shaders } = options;
	const rgb = kind === "rgb-outline";
	if (
		![width, height].every((v) => Number.isSafeInteger(v) && v > 0) ||
		shaders.length !== (rgb ? 2 : 3) ||
		values.some(
			(v) => v !== undefined && (!Number.isFinite(v) || v < 0 || v > 1)
		)
	)
		throw new RangeError("Invalid portrait edge inputs.");
	return rgb ? outline(options) : backdrop(options);
}
