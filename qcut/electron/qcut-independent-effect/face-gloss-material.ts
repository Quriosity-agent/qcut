import { fitVertices, fitSurface } from "./fitting-stream.js";
import { type LayerGraph, layerShader } from "./layer-composition.js";
import { surfaceCoordinates } from "./surface-coordinates.js";
import type { fitGeometry } from "./face-fit.js";

export const litSurface = { ...fitSurface, width: 8 };
export type Surface = ReturnType<typeof fitGeometry>;

export function reflectionValues({ bytes }: { bytes: Buffer }) {
	function scalar({
		key,
		min = 0,
		max = 1,
	}: {
		key: string;
		min?: number;
		max?: number;
	}) {
		const tag = Buffer.concat([
			Buffer.from(key, "ascii"),
			Buffer.from("004798ae05000000", "hex"),
		]);
		const at = bytes.indexOf(tag);
		if (
			at < 0 ||
			at !== bytes.lastIndexOf(tag) ||
			at + tag.length + 8 > bytes.length
		)
			throw new Error("Missing reflection parameter.");
		const value = bytes.readDoubleLE(at + tag.length);
		if (!(value >= min && value <= max))
			throw new RangeError("Invalid reflection parameter.");
		return value;
	}
	return {
		rotation:
			scalar({ key: "uRotation", min: -8, max: 8 }) +
			scalar({ key: "uEnvRotate", min: -8, max: 8 }),
		exposure: scalar({ key: "uEnvExposure", max: 8 }),
		normalScale:
			scalar({ key: "uNormalIntensity" }) *
			scalar({ key: "uEnviromentNormalInt" }),
		amount: scalar({ key: "uOpacity" }),
	};
}

export function lightingSurface({
	geometry,
	width,
	height,
}: {
	geometry: Surface;
	width: number;
	height: number;
}) {
	const array = new Float32Array(fitVertices * 8);
	const output = Buffer.from(array.buffer);
	const { indices } = geometry;
	const scale = 1.9988246 * Math.max(width, height);
	const sx = width / scale,
		sy = height / scale;
	const triangles = new Uint16Array(indices.length / 2);
	for (let i = 0; i < triangles.length; i++) {
		const index = indices.readUInt16LE(2 * i);
		if (index >= fitVertices)
			throw new RangeError("Face material outside the fitted surface.");
		triangles[i] = index;
	}
	if (triangles.length % 3) throw new Error("Truncated face material.");
	return ({ positions }: { positions?: Buffer }) => {
		array.fill(0);
		if (!positions) return output;
		if (positions.length !== fitVertices * 16)
			throw new RangeError("Wrong fitted vertex count.");
		// Projection already contains the model rotation. Accumulate area-weighted
		// normals in camera space to avoid faceting on the moving reflective edges.
		for (let i = 0; i < fitVertices; i++) {
			for (let j = 0; j < 4; j++)
				array[8 * i + j] = positions.readFloatLE(16 * i + j * 4);
		}
		for (let i = 0; i < triangles.length; i += 3) {
			const a = triangles[i] * 8,
				b = triangles[i + 1] * 8,
				c = triangles[i + 2] * 8;
			const ux = (array[b] - array[a]) * sx,
				uy = (array[b + 1] - array[a + 1]) * sy,
				uz = array[a + 3] - array[b + 3];
			const vx = (array[c] - array[a]) * sx,
				vy = (array[c + 1] - array[a + 1]) * sy,
				vz = array[a + 3] - array[c + 3];
			const nx = uy * vz - uz * vy,
				ny = uz * vx - ux * vz,
				nz = ux * vy - uy * vx;
			for (let j = 0; j < 3; j++) {
				const p = 8 * triangles[i + j] + 4;
				array[p] += nx;
				array[p + 1] += ny;
				array[p + 2] += nz;
			}
		}
		return output;
	};
}

export const glossVertex = `#version 410 core
layout(location=1) in vec2 uv;
${surfaceCoordinates}
uniform vec2 unproject;
out vec2 vUv,screenUV;
out vec3 axis,incident;
void main(){
 int v=gl_VertexID;
 gl_Position=vec4(unpackCoord(ivec2(0,v)),unpackCoord(ivec2(1,v)),unpackCoord(ivec2(2,v)),unpackCoord(ivec2(3,v)));
 if(gl_Position.w<=0.)gl_Position=vec4(0.,0.,0.,1.);
 vec3 n=vec3(unpackCoord(ivec2(4,v)),unpackCoord(ivec2(5,v)),unpackCoord(ivec2(6,v)));
 axis=length(n)>0.?normalize(n)*sign(n.z):vec3(0.,0.,1.);
 incident=vec3(gl_Position.xy*unproject,-gl_Position.w);
 vUv=uv;
 screenUV=gl_Position.xy/gl_Position.w*.5+.5;
}`;

export function glossLayer({
	graph,
	width,
	height,
	geometry,
	base,
	settings,
	strength,
	panorama = -8,
	visible,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	geometry: Surface;
	base: number;
	settings: ReturnType<typeof reflectionValues>;
	strength: number;
	panorama?: number;
	visible?: () => boolean;
}) {
	const focal = 1.9988246 * Math.max(width, height);
	const layer = graph.stage({
		vertex: glossVertex,
		geometry,
		depthClear: "transparent-replace",
		inputs: {
			base,
			surface: -4,
			specular: -5,
			bump: -6,
			paint: -7,
			panorama,
		},
		clock: visible ? () => [Number(visible())] : undefined,
		uniforms: {
			...settings,
			strength,
			unproject: [width / focal, height / focal],
		},
		source: layerShader({
			body: `
 in vec2 screenUV;
 in vec3 axis,incident;
 uniform sampler2D base,specular,bump,paint,panorama;
 uniform float rotation,exposure,normalScale,amount,strength;
 void main(){
 ${visible ? "if(qClock.x<.5)discard;" : ""}
 vec4 src=texture(base,screenUV);
 vec4 pigment=texture(paint,vUv);
 vec3 lit=src.rgb*(1.-pigment.a)+pigment.rgb;
 float coverage=texture(specular,vUv).r;
 if(coverage>0.){
 vec3 n=normalize(axis);
 vec3 delta=normalize(texture(bump,vUv).rgb*2.-1.);
 delta=normalize(mix(vec3(0.,0.,1.),delta,normalScale));
 vec3 tangent=vec3(1.,0.,0.)-n.x*(n+vec3(0.,0.,1.))/(1.+n.z);
 vec3 normal=normalize(mat3(tangent,cross(n,tangent),n)*delta);
 vec3 ray=normalize(reflect(incident,normal));
 vec2 coords=vec2(fract(atan(ray.x,-ray.z)/6.2831853-.25+rotation),acos(clamp(ray.y,-1.,1.))/3.14159265);
 lit+=texture(panorama,coords).rgb*(coverage*exposure);
 }
 pixel=vec4(mix(src.rgb,clamp(lit,0.,1.),strength*amount),src.a);
 }
 `,
		}),
	});
	return graph.blend({ background: base, foreground: layer });
}
