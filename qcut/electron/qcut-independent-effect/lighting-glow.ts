import { fragment } from "./seek-graph.js";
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

export function lightingLut({
	graph,
	layer,
	bytes,
	intensity,
}: {
	graph: LayerGraph;
	layer: number;
	bytes: Buffer;
	intensity: (frame: FrameTime) => number;
}) {
	return graph.stage({
		// uniAlpha is also a local parameter in the lookup function.
		source: fragment({ bytes })
			.replace("uniform float uniAlpha;", "")
			.replace(/void main\(\)\s*\{/, "void main(){float uniAlpha=qClock.x;"),
		inputs: { inputImageTexture: layer, inputImageTexture2: -2 },
		uniforms: { flipY: 0 },
		clock: (f) => [intensity(f)],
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
	spread,
}: {
	width: number;
	height: number;
	graph: LayerGraph;
	layer: number;
	materials: readonly Buffer[];
	brightness: (f: FrameTime) => number;
	threshold: number | ((f: FrameTime) => number);
	color?: number;
	spread?: number;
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
		spread: spread ?? (rgba ? 0.1 : 0.15),
		channels: rgba ? [1, 1.2, 1.4, 1] : [1, 1.2, 1.4],
		color: rgba ? [199 / 255, 226 / 255, 1] : [1, 1, 1],
	});
	if (rgba) graph.passes[glow - 1].uniforms.colorIns = color;
	return glow;
}
