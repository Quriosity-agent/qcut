import type { LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";

export function updatePortraitMask({
	bytes,
	expanded,
	retainOnEmpty = false,
	bottomUpStride,
}: {
	bytes: Uint8Array;
	expanded: Uint32Array;
	retainOnEmpty?: boolean;
	bottomUpStride?: number;
}) {
	if (bytes.length !== expanded.length)
		throw new Error("Unexpected portrait matte length.");
	// Lightweight matte passes sample the last uploaded texture during tracker loss.
	if (retainOnEmpty && !bytes.some(Boolean)) return;
	// Skin pipelines start with the bottom scanline. Fold the flip into RGBA expansion.
	if (!bytes.length) return;
	const stride = bottomUpStride ?? bytes.length;
	if (!Number.isInteger(stride) || stride <= 0 || bytes.length % stride !== 0)
		throw new Error("Invalid portrait mask stride.");
	for (let row = 0; row < bytes.length; row += stride) {
		const base = bytes.length - row - stride;
		for (let i = 0; i < stride; i++)
			expanded[row + i] = bytes[base + i] * 0x01010101;
	}
}

export function portraitCutout({
	graph,
	width,
	height,
	bytes,
	input = 0,
	threshold = 0.5,
	feather = 0.5,
	maskOnly = false,
	maskAlpha = false,
	maskTexture = -1,
	color = [1, 1, 1],
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	bytes: Buffer;
	input?: number;
	threshold?: number;
	feather?: number;
	maskOnly?: boolean;
	maskAlpha?: boolean;
	maskTexture?: number;
	color?: [number, number, number];
}) {
	return graph.stage({
		source: fragment({ bytes }),
		inputs: { u_mask: maskTexture, u_albedo: input, u_contour: 0 },
		uniforms: {
			u_hasBgMask: 1,
			u_maskAlpha: Number(maskAlpha),
			u_outputType: maskOnly ? 0 : 1,
			u_maskColor: color,
			u_threshold: threshold,
			u_feather: feather,
			u_ScreenParams: screenParams({ width, height }),
		},
	});
}
