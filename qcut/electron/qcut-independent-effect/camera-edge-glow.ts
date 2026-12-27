import type { FrameTime, LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

interface Size {
	width: number;
	height: number;
}

interface CameraGlow {
	graph: LayerGraph;
	input: number;
	shaders: readonly Buffer[];
	blurSize: Size;
	edgeSize?: Size;
	design: Size;
	intensity: (frame: FrameTime) => number;
}

export function cameraEdgeGlow({
	graph,
	input,
	shaders,
	blurSize,
	edgeSize,
	design,
	intensity,
}: CameraGlow) {
	if (shaders.length !== 6)
		throw new Error("Incomplete camera edge glow material.");
	const [blurX, blurY, edge, lightX, lightY, dodge] = shaders;
	// The offscreen allocation and the texel grid have different scales.
	function pair({
		start,
		materials,
		step,
		scale,
	}: {
		start: number;
		materials: Buffer[];
		step: number;
		scale: number;
	}) {
		let layer = start;
		for (const [axis, bytes] of materials.entries()) {
			layer = graph.stage({
				...blurSize,
				source: fragment({ bytes }),
				inputs: { inputImageTexture: layer },
				uniforms: {
					imageWidth: Math.max(1, Math.trunc(design.width * scale)),
					imageHeight: Math.max(1, Math.trunc(design.height * scale)),
					blurStep: axis === 0 ? [step, 0] : [0, step],
				},
			});
		}
		return layer;
	}
	const blurred = pair({
		start: input,
		materials: [blurX, blurY],
		step: 2,
		scale: 0.5,
	});
	const edges = graph.stage({
		...edgeSize,
		source: fragment({ bytes: edge, replace: { intensity: "qClock.x" } }),
		inputs: { inputImageTexture: input, blurTexture: blurred },
		uniforms: {},
		clock: (frame) => [intensity(frame)],
	});
	const glow = pair({
		start: edges,
		materials: [lightX, lightY],
		step: 1,
		scale: 0.35,
	});
	return graph.stage({
		source: fragment({ bytes: dodge }),
		inputs: { inputImageTexture: input, maskTexture: glow },
		uniforms: {},
	});
}
