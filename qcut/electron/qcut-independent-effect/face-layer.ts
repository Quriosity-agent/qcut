import {
	projectFaceMesh,
	storedFaceCamera,
	type FacePropSample,
} from "./face-prop-transform.js";
import { type Vec, rotate } from "./face-rotation.js";
import { pairedShaders } from "./layer-vertex.js";
import type { FrameTime, LayerGraph } from "./layer-composition.js";

export interface TrackedLayer {
	graph: LayerGraph;
	width: number;
	height: number;
	current: () => FacePropSample | null;
}
const quad = {
	points: Buffer.from(
		new Float32Array([-1, -1, 0, 0, 1, -1, 1, 0, -1, 1, 0, 1, 1, 1, 1, 1])
			.buffer
	),
	indices: Buffer.from(new Uint16Array([0, 1, 2, 2, 1, 3]).buffer),
};
const hidden = new Float32Array(16);
hidden.set([2, 2, 0, 1], 12);
export function faceLayer({
	graph,
	width,
	height,
	current,
	vertex,
	fragment,
	texture,
	size,
	scale,
	offset,
	pivot = [0.5, 0.5],
	rotateWithFace = true,
	angle,
	opacity = 1,
	sequence = false,
}: TrackedLayer & {
	vertex: Buffer;
	fragment: Buffer;
	texture: number;
	size: [number, number];
	scale: number;
	offset: Vec;
	pivot?: [number, number];
	rotateWithFace?: boolean;
	angle?: (frame: FrameTime) => number;
	opacity?: number;
	sequence?: boolean;
}) {
	const shaders = pairedShaders({
		fragment,
		vertex,
		mesh: true,
		replace: {
			u_angle: "qClock.x",
			u_MVP: "mat4(columns[0],columns[1],columns[2],columns[3])",
		},
	});
	return graph.stage({
		...shaders,
		vertex: shaders.vertex.replace(
			"void main()",
			"uniform vec4 columns[4];\nvoid main()"
		),
		geometry: quad,
		depthClear: "transparent",
		inputs: { u_seqTexture: texture },
		uniforms: {
			u_pivot: pivot,
			u_seqTexSize: size,
			u_scale: scale,
			u_compScale: [1, 1],
			u_center: [0.5, 0.5],
			u_texFlag: Number(!sequence),
			u_yFlip: Number(!sequence),
			u_opacity: opacity,
		},
		clock: (frame) => [angle?.(frame) ?? 0],
		samples: [
			{
				name: "columns",
				width: 4,
				count: 4,
				sample: () => {
					const matrix = current()?.camera;
					if (!matrix) return hidden;
					const camera = storedFaceCamera({ matrix });
					if (!rotateWithFace) camera.axes = rotate({});
					return projectFaceMesh({
						camera,
						width,
						height,
						offset,
						scale: [1, 1, 1],
					});
				},
			},
		],
	});
}
