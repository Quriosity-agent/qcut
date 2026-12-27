import { indexedMeshData } from "./layer-vertex.js";

export function vertexHalf({ bytes, at }: { bytes: Buffer; at: number }) {
	const word = bytes.readUInt16LE(at),
		exp = (word >> 10) & 31;
	if (exp === 31) throw new RangeError("Invalid vertex offset.");
	return (
		(word & 32768 ? -1 : 1) *
		((word & 1023) + (exp ? 1024 : 0)) *
		2 ** ((exp || 1) - 25)
	);
}
export function animatedDigit({
	mesh,
	texture,
	width,
	height,
	frames,
}: {
	mesh: Buffer;
	texture: Buffer;
	width: number;
	height: number;
	frames: number;
}) {
	const {
		start,
		vertices: n,
		indices,
	} = indexedMeshData({
		bytes: mesh,
		stride: 17,
		maxVertices: 2048,
		maxIndices: 12288,
	});
	if (
		!Number.isInteger(frames) ||
		frames < 31 ||
		frames > 32 ||
		!Number.isInteger(width) ||
		width < 1 ||
		width > 512 ||
		!Number.isInteger(height) ||
		height < 1 ||
		height > 128
	)
		throw new RangeError("Invalid animation dimensions.");
	// XYZ use three rows per pose. Packing float bits into RGBA8 avoids the vertex uniform limit on the largest mesh.
	const points = Buffer.alloc(n * 16),
		pixels = Buffer.alloc(3 * n * frames * 4);
	const origin = texture.length - width * height * 6;
	if (origin < 0 || height % frames)
		throw new RangeError("Invalid digit animation.");
	for (let j = 0; j < n; j++) {
		const base = start + j * 68;
		const a = Array.from({ length: 7 }, (_, k) =>
			mesh.readFloatLE(base + 4 * k)
		);
		if (!a.every(Number.isFinite))
			throw new RangeError("Invalid digit vertex.");
		points.writeFloatLE(a[3], 16 * j + 8);
		points.writeFloatLE(a[4], 16 * j + 12);
		if (a[6] <= 0.1) continue;
		const x = Math.floor(a[5] * width),
			y = Math.floor((1 - a[6]) * height);
		if (x < 0 || x >= width || y < 0 || y >= height / frames)
			throw new RangeError("Invalid offset coordinate.");
		for (let t = 0; t < frames; t++) {
			const p = origin + (x + (y + (t * height) / frames) * width) * 6;
			for (let k = 0; k < 3; k++) {
				const value =
					a[k] +
					(k === 0 ? -1 : 1) * vertexHalf({ bytes: texture, at: p + 2 * k });
				if (!Number.isFinite(Math.fround(value)))
					throw new RangeError("Invalid digit point.");
				pixels.writeFloatLE(value, 4 * ((t * 3 + k) * n + j));
			}
		}
	}
	const vertex = `#version 410 core
layout(location=1) in vec2 qUv;
out vec2 vUv;
uniform vec4 qClock,qExtra;
uniform sampler2D positions;
float value(int row){
 uvec4 b=uvec4(round(texelFetch(positions,ivec2(gl_VertexID,row),0)*255.));
 return uintBitsToFloat(b.r|(b.g<<8)|(b.b<<16)|(b.a<<24));
}
vec3 pose(int t){
 return vec3(value(t),value(t+1),value(t+2));
}
void main(){
 int k=3*int(qExtra.x);
 vec3 p=mix(pose(k),pose(k+3),fract(qExtra.x));
 gl_Position=vec4(p.xy*qClock.xy,p.z*qClock.z+qExtra.z,p.z*qClock.w+qExtra.y);
 vUv=qUv;
}`;
	return {
		atlas: { width: n, height: frames * 3, pixels },
		vertex,
		geometry: { indices, points },
		depthClear: "transparent-replace" as const,
	};
}
