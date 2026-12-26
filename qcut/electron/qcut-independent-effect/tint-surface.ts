import type { FacePropSample } from "./face-prop-transform.js";
import { surfaceCoordinates } from "./surface-coordinates.js";

const vertexCount = 248;
const indexCount = 1113;
const meshSlots = 6;
const stride = 5;
export const faceSurface = { width: vertexCount * 2, height: 1, stream: true };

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

export function faceGeometry({ bytes }: { bytes: Buffer }) {
	const vertices = payload({
		bytes,
		tag: "6e587acf18000000",
		count: vertexCount * meshSlots * stride,
		size: 4,
	});
	const triangles = payload({
		bytes,
		tag: "5f2c286b16000000",
		count: indexCount,
		size: 2,
	});
	if (vertices + vertexCount * meshSlots * stride * 4 > triangles - 12)
		throw new Error("Overlapping face surface arrays.");
	const indices = bytes.subarray(triangles, triangles + indexCount * 2);
	for (let j = 0; j < indexCount; j++)
		if (indices.readUInt16LE(j * 2) >= vertexCount)
			throw new Error("Invalid face surface index.");
	const points = Buffer.alloc(vertexCount * 16);
	for (let j = 0; j < vertexCount; j++) {
		const offset = vertices + j * stride * 4;
		const u = bytes.readFloatLE(offset + 12);
		const v = bytes.readFloatLE(offset + 16);
		if (!(Math.abs(u) <= 4 && Math.abs(v) <= 4))
			throw new Error("Invalid face surface UV.");
		points.writeFloatLE(u, j * 16 + 8);
		points.writeFloatLE(v, j * 16 + 12);
	}
	return { points, indices };
}

export function surfacePacket({ sample }: { sample: FacePropSample }) {
	if (sample.points.length !== vertexCount)
		throw new Error("Expected 248 face vertices.");
	const bytes = Buffer.allocUnsafe(vertexCount * 8);
	for (const [j, { x, y }] of sample.points.entries()) {
		if (!(Math.abs(x) <= 65536 && Math.abs(y) <= 65536))
			throw new Error("Invalid face surface vertex.");
		bytes.writeFloatLE(x, j * 8);
		bytes.writeFloatLE(y, j * 8 + 4);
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
