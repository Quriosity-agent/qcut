import type { FacePropSample } from "./face-prop-transform.js";
import { surfaceCoordinates } from "./surface-coordinates.js";

export const vertexCount = 248;
export const eyeVertices = 174;
export const faceSlots = 5;
export const eyeSlots = faceSlots;
export const eyeSurface = {
	width: eyeVertices * eyeSlots * 2,
	height: 1,
	stream: true,
};
export const faceSurface = { width: vertexCount * 2, height: 1, stream: true };

export const crowdSurface = {
	...faceSurface,
	width: faceSurface.width * faceSlots,
};
interface MeshFlags {
	eyes?: boolean;
	crowd?: boolean;
}
export function meshLayout({ eyes, crowd }: MeshFlags) {
	if (eyes && crowd) throw new Error("Conflicting mesh surfaces.");
	const vertices = eyes ? eyeVertices : vertexCount;
	const slots = eyes || crowd ? faceSlots : 1;
	return {
		vertices,
		slots,
		packetBytes: (1 + vertices * slots * 2) * Float32Array.BYTES_PER_ELEMENT,
	};
}
function payload({
	bytes,
	tag,
	count,
	size,
}: {
	bytes: Buffer;
	tag: string;
	count: number;
	size: number;
}) {
	const header = Buffer.from(tag, "hex");
	const start = bytes.indexOf(header);
	const offset = start + header.length;
	if (
		start < 0 ||
		offset + 4 + count * size > bytes.length ||
		bytes.readUInt32LE(offset) !== count
	)
		throw new Error("Invalid face surface array.");
	return offset + 4;
}

const indexHeader = "5f2c286b16000000";
export function singleFaceIndices({ bytes }: { bytes: Buffer }) {
	const tag = Buffer.from(indexHeader, "hex");
	const first = bytes.indexOf(tag);
	return first >= 0 && first === bytes.lastIndexOf(tag);
}
export function faceGeometry({
	bytes,
	eyes = false,
	crowd = false,
	authored = false,
}: MeshFlags & {
	authored?: boolean;
	bytes: Buffer;
}) {
	const { vertices: count, slots: copies } = meshLayout({ eyes, crowd });
	return makeupGeometry({
		bytes,
		count,
		copies,
		indexCount: eyes ? 1002 : 1113,
		meshSlots: 6,
		stride: 5,
		authored,
	});
}

export function makeupGeometry({
	bytes,
	count,
	copies,
	indexCount,
	meshSlots,
	stride,
	authored = false,
}: {
	bytes: Buffer;
	count: number;
	copies: number;
	indexCount: number;
	meshSlots: 5 | 6;
	stride: 5 | 6;
	authored?: boolean;
}) {
	if (
		!Number.isInteger(copies) ||
		copies < 1 ||
		copies > faceSlots ||
		count * copies > 65536
	)
		throw new RangeError("Unexpected makeup surface count.");
	const vertices = payload({
		bytes,
		tag: "6e587acf18000000",
		count: count * meshSlots * stride,
		size: 4,
	});
	const triangles = payload({
		bytes,
		tag: indexHeader,
		count: indexCount,
		size: 2,
	});
	if (vertices + count * meshSlots * stride * 4 > triangles - 12)
		throw new Error("Overlapping face surface arrays.");
	const indices = Buffer.allocUnsafe(indexCount * copies * 2);
	for (let j = 0; j < indexCount; j++) {
		const index = bytes.readUInt16LE(triangles + j * 2);
		if (index >= count) throw new Error("Invalid face surface index.");
		for (let k = 0; k < copies; k++)
			indices.writeUInt16LE(index + k * count, (k * indexCount + j) * 2);
	}
	const points = Buffer.alloc(count * copies * 16);
	for (let j = 0; j < count * copies; j++) {
		const offset = vertices + j * stride * 4;
		if (authored) {
			const x = bytes.readFloatLE(offset);
			const y = bytes.readFloatLE(offset + 4);
			if (!(Math.abs(x) <= 65536 && Math.abs(y) <= 65536))
				throw new Error("Invalid authored face position.");
			points.writeFloatLE(x, j * 16);
			points.writeFloatLE(y, j * 16 + 4);
		}
		const u = bytes.readFloatLE(offset + 12);
		const v = bytes.readFloatLE(offset + 16);
		if (!(Math.abs(u) <= 4 && Math.abs(v) <= 4))
			throw new Error("Invalid face surface UV.");
		points.writeFloatLE(u, j * 16 + 8);
		points.writeFloatLE(v, j * 16 + 12);
	}
	return { points, indices };
}

export function surfacePacket({
	sample,
	eyes = false,
	crowd = false,
	repeatFirst = false,
}: MeshFlags & {
	repeatFirst?: boolean;
	sample: FacePropSample;
}) {
	const count = sample.points.length;
	const { vertices, slots, packetBytes } = meshLayout({ eyes, crowd });
	if (!count || count % vertices || count > slots * vertices)
		throw new Error(
			eyes
				? "Invalid eye vertex count."
				: crowd
					? "Invalid crowd vertex count."
					: "Expected 248 face vertices."
		);
	// Inactive slots collapse to degenerate triangles in the same draw.
	const bytes = Buffer.alloc(packetBytes - 4);
	for (const [j, actual] of sample.points.entries()) {
		const { x, y } = actual;
		if (!(Math.abs(x) <= 65536 && Math.abs(y) <= 65536))
			throw new Error("Invalid face surface vertex.");
		// Some meshes draw the same index buffer once per active subject.
		const point = repeatFirst ? sample.points[j % vertices] : actual;
		bytes.writeFloatLE(point.x, j * 8);
		bytes.writeFloatLE(point.y, j * 8 + 4);
	}
	return bytes;
}

export const faceSurfaceVertex = `#version 410 core
layout(location=1) in vec2 uv;
${surfaceCoordinates}
uniform vec2 canvas;
out vec2 vUv;
void main(){
 int offset=gl_VertexID*2;
 vec2 p=vec2(unpackCoord(ivec2(offset,0)),unpackCoord(ivec2(offset+1,0)));
 gl_Position=vec4(p*vec2(2.,-2.)/canvas+vec2(-1.,1.),0.,1.);
 vUv=uv;
}`;
