import type { FrameTime, LayerGraph } from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

export function lightingRayAxis({
	graph,
	width,
	height,
	flare,
	bytes,
	prefix,
	spread,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	flare: number;
	bytes: Buffer;
	prefix: "" | "u_";
	spread: (frame: FrameTime) => number;
}) {
	const source = fragment({ bytes, replace: { u_blurAdjust: "qClock.x" } });
	const inputs: Record<string, number> = {};
	let slab = flare;
	for (const [index, factor] of [0.5, 0.4, 0.3, 0.25, 0.2, 0.2].entries()) {
		const size = {
			width: Math.max(1, Math.floor(width * factor)),
			height: Math.max(1, Math.floor(height * factor)),
		};
		slab = graph.stage({
			...size,
			source,
			inputs: { [prefix + "inputImageTexture"]: slab },
			uniforms: {
				u_ScreenParams: screenParams(size),
				[prefix + "blurIns"]: 1 + 0.5 * Math.floor(index / 2),
				[prefix + "blurRadius"]: 2 ** (index + 1),
			},
			clock: (f) => [spread(f)],
		});
		inputs[prefix + "inputTex" + index] = slab;
	}
	return inputs;
}
