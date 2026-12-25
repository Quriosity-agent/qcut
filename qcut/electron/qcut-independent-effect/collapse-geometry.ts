export function collapseAtlas({ bytes }: { bytes: Buffer }) {
	const length = 512 * 1024 * 6;
	const start = bytes.length - length;
	if (start < 16 || bytes.readUInt32LE(start - 16) !== length)
		throw new Error("Invalid collapse animation atlas.");
	return bytes.subarray(start);
}
export function collapseGeometry({ model }: { model: Buffer }) {
	const start = model.indexOf(Buffer.from("6e587acf18000000", "hex")) + 12;
	const index = model.indexOf(Buffer.from("5f2c286b16000000", "hex")) + 12;
	const count = 4944;
	const end = index + 7614 * 2;
	if (
		start < 12 ||
		index < start + count * 40 ||
		end > model.length ||
		model.readUInt32LE(start - 4) !== count * 10 ||
		model.readUInt32LE(index - 4) !== 7614
	)
		throw new Error("Invalid collapse mesh.");
	const points = Buffer.alloc(count * 16);
	const positions = Buffer.alloc(384 * Math.ceil(count / 128) * 4);
	for (let i = 0; i < count; i++) {
		const offset = start + 40 * i;
		for (const component of [0, 4, 8, 24, 28, 32, 36])
			if (!Number.isFinite(model.readFloatLE(offset + component)))
				throw new Error("Invalid collapse vertex.");
		model.copy(positions, i * 12, offset, offset + 12);
		model.copy(points, i * 16, offset + 24, offset + 40);
	}
	const indices = model.subarray(index, end);
	for (let i = 0; i < indices.length; i += 2)
		if (indices.readUInt16LE(i) >= count)
			throw new Error("Invalid collapse index.");
	return { positions, geometry: { points, indices } };
}

// Retain the authored half-float bits in the worker's RGBA8 texture slots.
export const collapseVertex = `#version 410 core
layout(location=0) in vec2 uv;
layout(location=1) in vec2 lookup;
uniform sampler2D pose,normals,positions;
uniform float aspect;
uniform vec4 qClock;
out vec3 v_posWS,v_nDirWS,v_tDirWS,v_bDirWS;
out vec2 v_uv0;
vec2 pairAt(sampler2D atlas,int i) {
 uvec4 b=uvec4(round(texelFetch(atlas,ivec2(i%768,i/768),0)*255.));
 vec2 h=vec2(b.xz+256u*b.yw);
 vec2 exponent=floor(h/1024.);
 return (mod(h,1024.)+1024.*step(1.,exponent))*exp2(max(exponent,1.)-25.);
}
vec3 frame(sampler2D atlas,ivec2 p) {
 int k=(p.y*512+p.x)*3;
 vec2 a=pairAt(atlas,k/2),b=pairAt(atlas,k/2+1);
 return (k&1)==0?vec3(a,b.x):vec3(a.y,b);
}
vec3 readPose(sampler2D atlas,vec2 p) {

 return frame(atlas,clamp(ivec2(floor(p+.5)),ivec2(0),ivec2(511,1023)));
}
float origin(int c) {
 ivec2 p=ivec2(3*(gl_VertexID%128)+c,gl_VertexID/128);
 uvec4 b=uvec4(round(texelFetch(positions,p,0)*255.));
 return uintBitsToFloat(b.x|(b.y<<8u)|(b.z<<16u)|(b.w<<24u));
}
void main(){
 vec2 p=vec2(lookup.x,1.-lookup.y)*vec2(512,1024)-.5;
 p.y+=fract(qClock.x/91.)*90.;
 vec3 coord=vec3(origin(0),origin(1),origin(2))+mix(vec3(-1.7,-2.5,-2.2),vec3(1.7,2.4,.1),readPose(pose,p));
 vec3 n=readPose(normals,p)*2.-1.;
 gl_Position=vec4(1.9148581*coord.x,1.91485798*coord.z,1.00006354*coord.y+1.99812722,coord.y+2.);
 v_posWS=vec3(aspect*coord.x,coord.z,-coord.y-2.);
 v_nDirWS=vec3(n.x/aspect,n.z,-n.y);
 vec3 dir=normalize(v_nDirWS);
 v_tDirWS=normalize(cross(abs(dir.y)<.9?vec3(0,1,0):vec3(1,0,0),dir));
 v_bDirWS=normalize(cross(dir,v_tDirWS));
 v_uv0=uv;
}`;
