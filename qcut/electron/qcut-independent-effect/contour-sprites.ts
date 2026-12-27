import type { MatteContour } from "./matte-contours.js";

export interface StrokeOptions {
	width: number;
	height: number;
	maskWidth: number;
	maskHeight: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
}

export function contourStamps({
	contour,
	maskWidth,
	maskHeight,
	slots,
	ratio,
	count,
	positionAt,
	divisor,
}: {
	contour?: MatteContour;
	maskWidth: number;
	maskHeight: number;
	slots: Float32Array;
	ratio: number;
	count: number;
	positionAt: (options: { length: number; index: number }) => number;
	divisor: number;
}) {
	if (!contour) return 0;
	const { points } = contour;
	const n = points.length / 2 - 1;
	if (n <= 0) return 0;
	if (!Number.isSafeInteger(count) || count < 0 || slots.length < count * 4)
		throw new RangeError("Incomplete ink atlas buffer.");
	for (let k = 1; k <= count; k++) {
		const position = positionAt({ length: n, index: k });
		const start = (Math.floor(position) % n) * 2;
		const end = (Math.floor(position + n / divisor) % n) * 2;
		const i = (k - 1) * 4;
		slots[i] = (points[start] / maskWidth) * 2 - 1;
		slots[i + 1] = 1 - (points[start + 1] / maskHeight) * 2;
		// The scene quantizes the biased tangent before rotating a stamp.
		slots[i + 2] =
			0.2 + ((points[end] - points[start]) / maskWidth) * ratio * 0.2;
		slots[i + 3] =
			0.2 + ((points[start + 1] - points[end + 1]) / maskHeight) * 0.2;
	}
	return count;
}

export function stampStream({
	capacity,
	plates,
	tile,
}: {
	capacity: number;
	plates: 0 | 2;
	tile: string;
}) {
	return spriteStream({
		capacity,
		plates,
		varyings: "out vec4 screenPos; flat out int plate;",
		vertexBody: `
   plate=-sprite;
   if(plate>0){
    gl_Position=vec4(corner,0.,1.);
    screenPos=gl_Position;
    vUv=coord;
    return;
   }
   vec2 tangent=.2-data.zw;
   if(dot(tangent,tangent)==0.)return;
   vec2 axis=normalize(tangent);
   vec2 at=vec2(coord.x-.5,coord.y)*qClock.z*qClock.w;
   vec2 offset=mat2(axis.x,axis.y,-axis.y,axis.x)*at;
   gl_Position=vec4(data.xy+offset/vec2(qClock.w,1.),0.,1.);
   screenPos=gl_Position;
   ${tile}`,
	});
}

export function portraitStampScale({
	size,
	ratio,
}: {
	size: number;
	ratio: number;
}) {
	return (size / (ratio + 0.0001)) * (ratio < 1 ? 0.75 : 1);
}

// The frame worker streams RGBA8 planes. Each texel carries one little-endian
// Float32 so large source frames don't quantize subpixel translations.
export function spriteStream({
	capacity,
	vertexBody,
	varyings = "",
	plates = 0,
	stride = 4,
}: {
	capacity: number;
	vertexBody: string;
	varyings?: string;
	plates?: number;
	stride?: 4 | 5;
}) {
	if (
		!Number.isSafeInteger(capacity) ||
		capacity < 1 ||
		capacity > 65536 ||
		!Number.isSafeInteger(plates) ||
		plates < 0 ||
		plates > 2
	)
		throw new RangeError("Invalid contour sprite capacity.");
	const width = Math.min(capacity * stride, 1024);
	const height = Math.ceil((capacity * stride) / width);
	const bytes = Buffer.alloc(width * height * 4);
	const slots = new Float32Array(
		bytes.buffer,
		bytes.byteOffset,
		capacity * stride
	);
	const texture = { width, height, stream: true };
	const points = Buffer.from(
		new Float32Array([-1, -1, 0, 0, 1, -1, 1, 0, -1, 1, 0, 1, 1, 1, 1, 1])
			.buffer
	);
	const indices = Buffer.from(new Uint16Array([0, 1, 2, 2, 1, 3]).buffer);
	const geometry = { points, indices, instances: capacity + plates };
	const vertex = `#version 410 core
 layout(location=0) in vec2 corner;
 layout(location=1) in vec2 coord;
 uniform vec4 qClock,qExtra;
 uniform sampler2D positions;
 out vec2 vUv;
 ${varyings}
 float readValue(int i){
  uvec4 n=uvec4(round(texelFetch(positions,ivec2(i%${width},i/${width}),0)*255.));
  return uintBitsToFloat(n.r|(n.g<<8)|(n.b<<16)|(n.a<<24));
 }
 void main(){
  int sprite=gl_InstanceID-${plates};
  gl_Position=vec4(-2.,-2.,0.,1.);
  vUv=vec2(coord.x,1.-coord.y);
  if(sprite>=int(qClock.x))return;
  vec4 data=vec4(0.);
  if(sprite>=0){
   int i=sprite*${stride};
   data=vec4(readValue(i),readValue(i+1),readValue(i+2),readValue(i+3));
  }
  ${vertexBody}
 }`;
	return { bytes, slots, texture, geometry, vertex };
}

export function contourLineStream() {
	return spriteStream({
		capacity: 32768,
		stride: 4,
		vertexBody: `
 if(sprite<int(qClock.y))return;
 int i=(sprite+1)*4;
 vec4 nextPair=vec4(readValue(i),readValue(i+1),readValue(i+2),readValue(i+3));
 vec4 pair=mix(data,nextPair,coord.x);
 gl_Position=vec4(mix(pair.xy,pair.zw,coord.y),0.,1.);
 vUv=vec2(coord.y*2.-1.);`,
	});
}
