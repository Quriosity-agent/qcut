import { fragment } from "./seek-graph.js";
import type { LayerGraph } from "./layer-composition.js";
interface Plan {
	graph: LayerGraph;
	width: number;
	height: number;
	layer: number;
}
export function camcorderLowPass({
	graph,
	width,
	height,
	layer,
	materials,
	blur,
	step,
	sharpness,
	verticalOnly = false,
	verticalBlur = blur,
}: Plan & {
	materials: Buffer[];
	blur: number;
	step: number;
	sharpness: number;
	verticalOnly?: boolean;
	verticalBlur?: number;
}) {
	for (const [index, blurSize] of [blur, verticalBlur].entries()) {
		if (verticalOnly && index === 0) continue;
		layer = graph.stage({
			source: fragment({ bytes: materials[index] }),
			inputs: { inputImageTexture: layer },
			uniforms: { inputWidth: width, inputHeight: height, blurSize },
		});
	}
	const uniforms = {
		blurRadius: 2,
		imageWidth: width,
		imageHeight: height,
		blurStep1: step,
	};
	const soft = graph.stage({
		source: fragment({ bytes: materials[2] }),
		inputs: { inputImageTexture: layer },
		uniforms,
	});
	return graph.stage({
		source: fragment({ bytes: materials[3] }),
		inputs: { inputImageTexture: soft, firstBlurTexture: layer },
		uniforms: { ...uniforms, sharpness },
	});
}
export function camcorderLabels({
	graph,
	width,
	height,
	layer,
	materials,
	opacity,
	first,
}: Plan & { materials: Buffer[]; opacity: number; first: number }) {
	const uniforms = {
		baseTexWidth: width,
		baseTexHeight: height,
		uniAlpha: opacity,
	};
	const corners = graph.stage({
		source: fragment({ bytes: materials[0] }),
		inputs: {
			inputImageTexture: layer,
			LeftDownTexture: first,
			LeftUpTexture: first - 1,
			RightUpTexture: first - 2,
		},
		uniforms: {
			...uniforms,
			smallWidth: 0.06,
			scale: 1,
			LDoffset: [34.8, 32],
			LUoffset: [34.8, -32],
			RUoffset: [34, 31.8],
		},
	});
	return graph.stage({
		source: fragment({ bytes: materials[1] }),
		inputs: { inputImageTexture: corners, RightDownTexture: first - 3 },
		uniforms: {
			...uniforms,
			smallWidth: 0.03,
			scalerd: 0.85,
			RDoffset: [-35.9, 41.5],
		},
	});
}

export function camcorderNoise({
	graph,
	width,
	height,
	layer,
	bytes,
	grain,
	scale,
	texture,
}: Plan & { bytes: Buffer; grain: number; scale: number; texture: number }) {
	// The material uses a zero-width luma ramp at 3.75, beyond the full RGBA8 range.
	const source = fragment({ bytes }).replace(
		/smoothstep\(u_Range\.x-u_Range\.y,\s*u_Range\.x,\s*gray\)/,
		"0.0"
	);
	return graph.stage({
		source,
		inputs: { u_albedo: layer, u_Paper: texture },
		uniforms: {
			u_ScreenParams: [width, height],
			u_Alpha: grain,
			texScale: scale,
		},
	});
}
