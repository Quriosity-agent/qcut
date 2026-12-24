// These scenes render into a square before compositing at the clip aspect.
export const sceneSide = 1024;
export const sceneQuad = `#version 410 core
out vec2 vUv;
void main(){
 vUv=vec2(1-(gl_VertexID&1),gl_VertexID>>1);
 gl_Position=vec4((vUv-.5)*20.013144,0.,10.);
}`;
const gridVertex = `#version 410 core
layout(location=0) in vec2 position;
layout(location=1) in vec2 uv;
out vec2 vUv;
void main(){
 vUv=uv;
 gl_Position=vec4(position*2.0013144,0.,10.);
}`;
// Using the same strip boundaries matters when interpolated UVs seed the noise.
export function sceneGrid() {
	const points = new Float32Array(202 * 4);
	const indices = new Uint16Array(100 * 6);
	for (let i = 0; i <= 100; i++) {
		const x = (i - 50) / 10,
			u = i / 100;
		points.set([x, -5, u, 0, x, 5, u, 1], i * 8);
		const j = i * 2;
		if (i < 100) indices.set([j, j + 1, j + 2, j + 2, j + 1, j + 3], i * 6);
	}
	return {
		vertex: gridVertex,
		geometry: {
			points: Buffer.from(points.buffer),
			indices: Buffer.from(indices.buffer),
		},
	};
}

export const sceneFocalLength = Math.fround(2.0013144);
export function sceneFaces({ count }: { count: number }) {
	if (!Number.isInteger(count) || count < 1 || count > 128)
		throw new Error("Invalid scene face count.");
	const points = new Float32Array(count * 16);
	const indices = new Uint16Array(count * 6);
	for (let i = 0; i < count; i++) {
		const j = i * 4;
		for (let k = 0; k < 4; k++)
			points.set([1 - (k & 1), k >> 1, i, 0], (j + k) * 4);
		indices.set([j, j + 2, j + 1, j + 2, j + 3, j + 1], i * 6);
	}
	return {
		points: Buffer.from(points.buffer),
		indices: Buffer.from(indices.buffer),
	};
}
