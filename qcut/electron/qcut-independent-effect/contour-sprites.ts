export interface StrokeOptions {
	width: number;
	height: number;
	maskWidth: number;
	maskHeight: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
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
