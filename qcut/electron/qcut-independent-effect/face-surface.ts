import { decodeRigidMesh } from "./skinned-mesh.js";
import { fragment } from "./seek-graph.js";
import type { LayerGraph } from "./layer-composition.js";
import {
	estimateFaceCamera,
	projectFaceMesh,
	type FacePropSample,
} from "./face-prop-transform.js";

export function rigidSurface({ bytes }: { bytes: Buffer }) {
	const { positions, indices } = decodeRigidMesh({ bytes });
	const points = Buffer.alloc((positions.length / 3) * 16);
	for (let i = 0; i < positions.length / 3; i++) {
		for (let axis = 0; axis < 3; axis++)
			points.writeFloatLE(positions[i * 3 + axis], i * 16 + axis * 4);
		points.writeFloatLE(1, i * 16 + 12);
	}
	return {
		points,
		indices: Buffer.from(
			indices.buffer,
			indices.byteOffset,
			indices.byteLength
		),
	};
}

const vertex = `#version 410 core
layout(location=0) in vec2 positionXY;
layout(location=1) in vec2 positionZW;
uniform vec4 cameraColumns[4];
void main(){
 mat4 projection=mat4(cameraColumns[0],cameraColumns[1],cameraColumns[2],cameraColumns[3]);
 gl_Position=projection*vec4(positionXY,positionZW);
}`;

export function faceSurface({
	graph,
	mesh,
	material,
	width,
	height,
	readFace,
	visible,
	offset,
	scale,
}: {
	graph: LayerGraph;
	mesh: Buffer;
	material: Buffer;
	width: number;
	height: number;
	readFace: () => FacePropSample | null;
	visible: () => boolean;
	offset: [number, number, number];
	scale: [number, number, number];
}) {
	const hidden = new Float32Array(16);
	hidden.set([2, 2, 0, 1], 12);
	return graph.stage({
		source: fragment({ bytes: material }),
		vertex,
		depthClear: "transparent-replace",
		geometry: rigidSurface({ bytes: mesh }),
		inputs: {},
		uniforms: {},
		samples: [
			{
				name: "cameraColumns",
				width: 4,
				count: 4,
				sample: () => {
					if (!visible()) return hidden;
					const sample = readFace();
					const camera = sample
						? estimateFaceCamera({ sample, width, height })
						: null;
					return camera
						? projectFaceMesh({ camera, width, height, offset, scale })
						: hidden;
				},
			},
		],
	});
}
