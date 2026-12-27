import type { FrameTime, LayerGraph } from "./layer-composition.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

export function adjustCameraGlow({
	graph,
	width,
	height,
	layer,
	materials,
	radius,
	threshold,
	brightness,
	highlight,
	destination,
	output,
	whiteRamp = false,
	fullResolutionMask = whiteRamp,
	shadow = [1, 1, Number(whiteRamp)],
}: {
	whiteRamp?: boolean;
	fullResolutionMask?: boolean;
	shadow?: number[];
	graph: LayerGraph;
	width: number;
	height: number;
	layer: number;
	materials: readonly Buffer[];
	radius: number;
	threshold: (f: FrameTime) => number;
	brightness: (f: FrameTime) => number;
	highlight: number[];
	destination?: number;
	output?: { width: number; height: number };
}) {
	if (materials.length !== 4 || !(radius >= 0 && radius <= 100))
		throw new Error("Invalid adjustable glow.");
	const [mask, x, y, mix] = materials;
	// Truncation after scaling makes a radius of 100 slightly smaller than a tenth.
	const factor = 1 - (radius / 100) * (fullResolutionMask ? 0.5 : 0.9);
	const small = {
		width: Math.max(1, Math.trunc(width * factor)),
		height: Math.max(1, Math.trunc(height * factor)),
	};
	let glow = graph.stage({
		...(fullResolutionMask ? {} : small),
		source: fragment({ bytes: mask, replace: { threshold: "qClock.x" } }),
		inputs: { u_albedo: layer },
		uniforms: { flagGlowColor: Number(whiteRamp) },
		clock: (f) => [threshold(f)],
	});
	for (const [bytes, key] of [
		[x, "horzR"],
		[y, "vertR"],
	] as const) {
		glow = graph.stage({
			...small,
			source: fragment({ bytes }),
			inputs: { inputTexture: glow },
			uniforms: {
				[key]: fullResolutionMask ? radius : radius * factor,
				sigma: 4,
				u_ScreenParams: screenParams(small),
			},
		});
	}
	const composite = fragment({
		bytes: mix,
		replace: { intensity: "qClock.x" },
	});
	// This target already contains the transformed portrait when the glow is drawn.
	const source =
		destination === undefined
			? composite
			: composite.replace("void main", "void shadeGlow") +
				"\nuniform sampler2D qDestination;\nvoid main(){shadeGlow();pixel=mix(texture(qDestination,vUv),clamp(pixel,0.,1.),pixel.a);}";
	return graph.stage({
		...output,
		source,
		inputs: {
			u_albedo: layer,
			inputTexture: glow,
			...(destination === undefined ? {} : { qDestination: destination }),
		},
		uniforms: {
			ColorA: highlight,
			ColorB: shadow,
			flagGlowColor: Number(whiteRamp),
		},
		clock: (f) => [brightness(f)],
	});
}
