import { layerAnimation } from "./layer-animation.js";
import type { LayerGraph, FrameTime } from "./layer-composition.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";

export function lightingKeys({ script }: { script: Buffer }) {
	// These exports interpolate the endpoints even for keys carrying spatial tangents.
	return layerAnimation({
		animation: script,
		trackTable: "ae_attribute",
		endpointsOnly: true,
		subdivisions: 14,
	});
}

export function lightingGlow({
	width,
	height,
	graph,
	layer,
	materials,
	brightness,
	threshold,
	color,
}: {
	width: number;
	height: number;
	graph: LayerGraph;
	layer: number;
	materials: readonly Buffer[];
	brightness: (f: FrameTime) => number;
	threshold: number | ((f: FrameTime) => number);
	color?: number;
}) {
	if (materials.length !== 6) throw new Error("Incomplete lighting glow.");
	const w = Math.min(360, width);
	const rgba = color !== undefined;
	const glow = splitChannelGlow({
		plan: { width, height, graph },
		layer,
		materials,
		brightness,
		threshold,
		size: { width: w, height: Math.max(1, Math.floor((height * w) / width)) },
		mirror: true,
		spread: rgba ? 0.1 : 0.15,
		channels: rgba ? [1, 1.2, 1.4, 1] : [1, 1.2, 1.4],
		color: rgba ? [199 / 255, 226 / 255, 1] : [1, 1, 1],
	});
	if (rgba) graph.passes[glow - 1].uniforms.colorIns = color;
	return glow;
}
