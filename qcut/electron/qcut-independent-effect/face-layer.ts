import { fragment as layerShader } from "./seek-graph.js";
import {
	projectFaceMesh,
	storedFaceCamera,
	type FacePropSample,
} from "./face-prop-transform.js";
import { type Vec, rotate, rollBasis } from "./face-rotation.js";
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
	rotateWithFace?: boolean | "roll";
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
			u_yFlip: 1,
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
					if (rotateWithFace === "roll") camera.axes = rollBasis(camera);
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

export function transformFaceLayer({
	graph,
	width,
	height,
	layer,
	front,
	base,
	alpha = 1,
	clock,
}: Pick<TrackedLayer, "graph" | "width" | "height"> & {
	layer: Buffer;
	front: number;
	base?: number;
	alpha?: number;
	clock: (frame: FrameTime) => number[];
}) {
	const aspect = width / height;
	const depth = aspect / Math.tan((19.8 * Math.PI) / 180);
	return graph.stage({
		source: layerShader({ bytes: layer })
			.replace(
				"uniform mat4 u_mvMat;",
				"uniform float distanceZ;\n#define u_mvMat mat4(qClock.xy,0.,0.,qClock.zw,0.,0.,0.,0.,1.,0.,qExtra.xy,-distanceZ,1.)\n"
			)
			.replace(
				"uniform mat4 u_pMat;",
				"uniform vec2 lens;\n#define u_pMat mat4(lens.x,0.,0.,0.,0.,lens.y,0.,0.,0.,0.,0.,0.,0.,0.,-1.,5.)\n"
			),
		inputs: { u_sourceTexture: front, u_baseTexure: base ?? 0 },
		uniforms: {
			distanceZ: depth,
			lens: [aspect / depth, 1 / depth],
			u_hasTrs: 1,
			u_hasSourceTexture: 1,
			u_hasBaseTexture: 1,
			u_hasBlend: Number(base !== undefined),
			u_alpha: alpha,
		},
		clock,
	});
}
