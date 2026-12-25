function block({
	bytes,
	tag,
	from = 0,
}: {
	bytes: Buffer;
	tag: string;
	from?: number;
}) {
	const at = bytes.indexOf(Buffer.from(tag, "hex"), from);
	if (at < 0 || at + 12 > bytes.length)
		throw new RangeError("Missing animated surface.");
	return at + 12;
}
function half({ bytes, at }: { bytes: Buffer; at: number }) {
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
	const start = block({ bytes: mesh, tag: "6e587acf18000000" }),
		n = mesh.readUInt32LE(start - 4) / 17;
	const end = start + n * 68;
	if (!Number.isInteger(n) || n < 3 || n > 2048 || end > mesh.length)
		throw new RangeError("Invalid digit vertices.");
	const first = block({ bytes: mesh, tag: "5f2c286b16000000", from: end }),
		len = mesh.readUInt32LE(first - 4);
	if (!len || len % 3 || len > 12288 || first + len * 2 > mesh.length)
		throw new RangeError("Invalid digit faces.");
	const indices = mesh.subarray(first, first + len * 2);
	for (let j = 0; j < len; j++)
		if (indices.readUInt16LE(j * 2) >= n)
			throw new RangeError("Invalid digit index.");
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
					a[k] + (k === 0 ? -1 : 1) * half({ bytes: texture, at: p + 2 * k });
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
