import {
	meshFloats,
	meshObjects,
	meshRecords,
	meshSurface,
	meshVector,
} from "./skinned-mesh.js";
import { layerShader, type LayerGraph } from "./layer-composition.js";
import { surfaceCoordinates } from "./surface-coordinates.js";

const landmarkCount = 1220;

export function blendShapeOffsets({ bytes }: { bytes: Buffer }) {
	const [shape] = meshObjects({ bytes });
	if (shape.type !== 0x363e9d02)
		throw new Error("Expected a face blend shape.");
	const [channel] = meshRecords({
		bytes: shape.fields()(0x091a4591, 34),
		type: 0x5bbf8a9b,
		limit: 1,
	});
	const [target] = meshRecords({
		bytes: channel(0xcfb0ab5f, 34),
		type: 0x4901bb09,
		limit: 1,
	});
	const weight = target(0x510fadc0, 5);
	const keys = meshVector({ bytes: target(0x9e46d684, 22), width: 2 });
	const data = meshFloats(
		meshVector({ bytes: target(0x0a809326, 24), width: 4 })
	);
	const count = keys.length / 2;
	if (
		weight.length !== 8 ||
		weight.readDoubleLE() !== 1 ||
		count < 1 ||
		count > landmarkCount ||
		data.length !== 6 * count
	)
		throw new Error("Invalid sparse blend shape.");
	const points = Buffer.alloc(landmarkCount * 16);
	let previous = -1;
	for (let i = 0; i < count; i++) {
		const index = keys.readUInt16LE(i * 2);
		if (index <= previous || index >= landmarkCount)
			throw new RangeError("Invalid blend shape index.");
		previous = index;
		// The last three components displace normals, unused by the screen projection.
		for (let axis = 0; axis < 3; axis++) {
			const value = data[i * 6 + axis];
			if (Math.abs(value) > 32)
				throw new RangeError("Invalid blend shape offset.");
			points.writeFloatLE(value, index * 16 + axis * 4);
		}
	}
	return points;
}

export function blendShapeGeometry({
	mesh,
	shape,
}: {
	mesh: Buffer;
	shape: Buffer;
}) {
	const [model] = meshObjects({ bytes: mesh });
	if (model.type !== 0xabd93b38)
		throw new Error("Expected a face deformation surface.");
	const { attr, indices, uv } = meshSurface({ field: model.fields() });
	if (
		attr.stride !== 25 ||
		attr.skin ||
		![1220, 1427].includes(uv.length / 2) ||
		indices.length !== 7146 ||
		indices.some((i) => i >= landmarkCount)
	)
		throw new Error("Unsupported face deformation topology.");
	return {
		points: blendShapeOffsets({ bytes: shape }),
		indices: Buffer.from(
			indices.buffer,
			indices.byteOffset,
			indices.byteLength
		),
	};
}

const vertex = `#version 410 core
layout(location=0) in vec2 deltaXY;
layout(location=1) in vec2 deltaZ;
${surfaceCoordinates}
uniform vec4 basis[3];
out vec2 vUv;
out vec3 samplePosition;
void main(){
 ivec2 i=ivec2(0,gl_VertexID);
 vec4 p=vec4(unpackCoord(i),unpackCoord(i+ivec2(1,0)),unpackCoord(i+ivec2(2,0)),unpackCoord(i+ivec2(3,0)));
 samplePosition=p.xyw;
 gl_Position=p+basis[0]*deltaXY.x+basis[1]*deltaXY.y+basis[2]*deltaZ.x;
 vUv=vec2(0.);
 if(p.w<=0.||gl_Position.w<=0.)gl_Position=vec4(0.,0.,0.,1.);
}`;

export function deformFittedFace({
	graph,
	geometry,
	base,
	surface,
	sample,
	intermediate,
}: {
	graph: LayerGraph;
	geometry: ReturnType<typeof blendShapeGeometry>;
	base: number;
	surface: number;
	sample: () => readonly number[];
	intermediate?: { width: number; height: number };
}) {
	const source = intermediate
		? graph.stage({
				...intermediate,
				inputs: { image: base },
				uniforms: {},
				source: layerShader({
					body: `uniform sampler2D image;
  void main(){pixel=texture(image,vUv);}`,
				}),
			})
		: base;
	const face = graph.stage({
		vertex,
		geometry,
		depthClear: "transparent-replace",
		inputs: { surface, image: source },
		uniforms: {},
		samples: [{ name: "basis", width: 4, count: 3, sample }],
		source: layerShader({
			body: `
   in vec3 samplePosition;
   uniform sampler2D image;
   void main(){
    if(samplePosition.z<=0.)discard;
    pixel=texture(image,.5+.5*samplePosition.xy/samplePosition.z);
   }`,
		}),
	});
	return graph.stage({
		inputs: { base, face },
		uniforms: {},
		source: layerShader({
			body: `uniform sampler2D base,face;
   void main(){
    vec4 paint=texture(face,vUv);
    pixel=paint.a>0.?paint:texture(base,vUv);
   }`,
		}),
	});
}
