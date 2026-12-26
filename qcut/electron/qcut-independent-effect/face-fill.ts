import type { LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";
import { type faceGeometry, faceSurfaceVertex } from "./tint-surface.js";

interface FaceFill {
	graph: LayerGraph;
	width: number;
	height: number;
	geometry: ReturnType<typeof faceGeometry>;
}
export function fillSticker({
	graph,
	width,
	height,
	geometry,
	mask,
	texture,
}: FaceFill & { mask: Buffer; texture: number }) {
	return graph.stage({
		geometry,
		vertex: faceSurfaceVertex,
		source: fragment({ bytes: mask }).replace(
			"#define v_imageTexCoord vUv",
			"#define v_imageTexCoord vec2(vUv.x,1.-vUv.y)"
		),
		inputs: { surface: -1, u_imageTexture: texture },
		uniforms: { canvas: [width, height] },
		depthClear: "transparent",
	});
}
export function blendFill({
	graph,
	layer,
	front,
	base = 0,
	mode = 0,
}: {
	graph: LayerGraph;
	layer: Buffer;
	front: number;
	base?: number;
	mode?: number;
}) {
	return graph.stage({
		source: fragment({ bytes: layer }),
		inputs: { u_sourceTexture: front, u_baseTexure: base },
		uniforms: {
			u_hasSourceTexture: 1,
			u_hasBaseTexture: 1,
			u_hasBlend: 1,
			u_alpha: 1,
			u_blendMode: mode,
		},
	});
}
export function sunglasses({
	shaders,
	controls,
	...surface
}: FaceFill & { shaders: Buffer[]; controls: number[] }) {
	const { width, height, graph } = surface;
	if (shaders.length !== 3 || controls.length !== 1)
		throw new Error("Incomplete sunglasses material.");
	const [crop, mask, layer] = shaders;
	const scale = Math.fround(controls[0]);
	const texture = graph.stage({
		source: fragment({ bytes: crop }),
		inputs: { u_seqTexture: -3 },
		uniforms: {
			u_ScreenParams: screenParams({ width, height }),
			u_seqTexSize: [2000, 2000],
			u_scale: [scale, scale],
			u_edgeType: 3,
			u_opacity: 1,
		},
	});
	const front = fillSticker({ ...surface, mask, texture });
	blendFill({ graph, layer, front });
}
