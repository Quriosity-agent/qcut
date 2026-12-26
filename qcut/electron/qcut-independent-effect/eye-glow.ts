import type { LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { faceGeometry, faceSurfaceVertex } from "./tint-surface.js";

interface Resolution {
	width: number;
	height: number;
}

export function irisMask({
	graph,
	geometry,
	source,
	texture,
	canvas,
	target,
}: {
	graph: LayerGraph;
	geometry: ReturnType<typeof faceGeometry>;
	source: Buffer;
	texture: number;
	canvas: Resolution;
	target: Resolution;
}) {
	const uv = fragment({ bytes: source }).replace(
		"#define sucaiTexCoord vUv",
		"#define sucaiTexCoord vec2(2.*vUv.x-.5,2.75-4.*vUv.y)"
	);
	return graph.stage({
		...target,
		geometry,
		vertex: faceSurfaceVertex,
		source: uv,
		uniforms: { canvas: [canvas.width, canvas.height] },
		inputs: { surface: -1, sucaiImageTexture: texture },
		depthClear: "transparent-replace",
	});
}

export function eyeGlow({
	graph,
	shader,
	target,
	mask,
	range,
}: {
	graph: LayerGraph;
	shader: Buffer;
	target: Resolution;
	mask: number;
	range: number;
}) {
	const { width, height } = target;
	const source = fragment({ bytes: shader });
	const step = ({
		input,
		x,
		y,
		delay,
		gain,
	}: {
		input: number;
		x: number;
		y: number;
		delay: number;
		gain: number;
	}) =>
		graph.stage({
			width,
			height,
			source,
			inputs: { u_InputTex: input },
			uniforms: {
				u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
				u_BlurStep: [x, y],
				u_Strength: gain,
				u_BlurStrength: range,
				u_Delay: delay,
			},
		});
	const wideX = step({ input: mask, x: 2.5, y: 0, delay: 0.8, gain: 1 });
	const inner = step({ input: wideX, x: 0, y: 2.5, delay: 0.8, gain: 5 });
	const outerX = step({ input: inner, x: 4.2, y: 0, delay: 0.95, gain: 1 });
	const outer = step({ input: outerX, x: 0, y: 4.2, delay: 0.95, gain: 4 });
	return { mask, inner, outer };
}
