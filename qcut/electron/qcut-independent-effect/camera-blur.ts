import type { FrameTime, LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

export function cameraBlur({
	graph,
	input,
	bytes,
	width,
	height,
	steps,
	offset,
}: {
	graph: LayerGraph;
	input: number;
	bytes: Buffer;
	width: number;
	height: number;
	steps: readonly number[];
	offset: (frame: FrameTime) => readonly number[];
}) {
	const source = fragment({ bytes })
		.replace(/varying\s+vec2\s+v_uv\[8\];/, "")
		.replace("v_uv[i * 2 + 0]", "vUv + qClock.xy * float(i+1)")
		.replace("v_uv[i * 2 + 1]", "vUv - qClock.xy * float(i+1)");
	if (!source.includes("qClock.xy") || /\bv_uv\[/.test(source))
		throw new Error("Unexpected camera blur kernel.");
	let layer = input;
	for (const step of steps) {
		layer = graph.stage({
			width,
			height,
			source,
			inputs: { u_tex: layer },
			uniforms: {},
			clock: (frame) => offset(frame).map((value) => step * value),
		});
	}
	return layer;
}
