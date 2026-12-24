import type { FrameTime, LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

// Round at each native vector, quaternion and transform boundary. A single
// ULP can change which triangle accepts a ray on the mirrored diagonal.
export function orbitTransform({
	scale,
	angle,
}: {
	scale: number;
	angle: number;
}) {
	const round = Math.fround;
	const size = round(round(scale) / 100);
	const radians = round((round(angle) * Math.PI) / 180);
	const z = round(Math.sin(-radians / 2));
	const w = round(Math.cos(-radians / 2));
	const cosine = round(1 - round(2 * z * z));
	const sine = round(2 * z * w);
	return [size, radians, round(cosine * size), round(sine * size)];
}

export function orbitLens({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	const aspect = width / height;
	const depth = aspect / Math.tan((39.6 * Math.PI) / 360);
	const fov = Math.fround((360 * Math.atan(1 / depth)) / Math.PI);
	const halfAngle = Math.fround(Math.fround(fov / 360) * Math.fround(Math.PI));
	const focalY = Math.fround(
		Math.fround(Math.cos(halfAngle)) / Math.fround(Math.sin(halfAngle))
	);
	const focalX = Math.fround(focalY / Math.fround(aspect));
	const near = 0.1;
	const far = 1000;
	return {
		aspect,
		depth,
		rayScale: [
			1 / focalX,
			1 / focalY,
			Math.fround(near + far) / (2 * near * far),
		],
	};
}

// Preserve the material’s triangle intersections and mirrored fallback along the shared diagonal.
export function orbitSource({ bytes }: { bytes: Buffer }) {
	const view = `
 uniform float depth;
 uniform vec3 rayScale;
 mat4 orbitView(){
  vec2 column=qClock.zw;
  return mat4(vec4(qExtra.xy,0.,0.),vec4(-column.y,column.x,0.,0.),vec4(0.,0.,1.,0.),vec4(0.,0.,-depth,1.));
 }
 vec3 orbitDirection(vec3 v){
  return v*inversesqrt(fma(v.z,v.z,fma(v.y,v.y,v.x*v.x)));
 }
 #define u_mvMat orbitView()
 #define u_pMat mat4(rayScale.x,0.,0.,0.,0.,rayScale.y,0.,0.,0.,0.,0.,0.,0.,0.,-1.,rayScale.z)
`;
	const shader = fragment({ bytes });
	if (
		!shader.includes("uniform mat4 u_mvMat;") ||
		!shader.includes("uniform mat4 u_pMat;")
	)
		throw new Error("Invalid orbit projection.");
	return (
		shader
			.replace("uniform mat4 u_mvMat;", view)
			.replace("uniform mat4 u_pMat;", "")
			.replace(
				"normalize((_505.xyz / vec3(_t16.w)) - vec3(0.0))",
				"orbitDirection(_505.xyz/_t16.w)"
			)
			// Metal combines the signed columns before scaling the ray plane by ten.
			.replaceAll(
				/\(_p0 \* vec4\((-?10\.0), (-?10\.0), 0\.0, 1\.0\)\)\.xyz/g,
				"((_p0[0]*sign($1)+_p0[1]*sign($2))*10.+_p0[3]).xyz"
			)
			.replaceAll(
				/(_524|_529) ([+-]) (vec3\([^;]+\))/g,
				(_match, corner: string, op: string, delta: string) => {
					const ray =
						corner === "_524"
							? "_p0[0].xyz-_p0[1].xyz"
							: "_p0[1].xyz-_p0[0].xyz";
					return `fma(${ray},vec3(10.),_p0[3].xyz${op}${delta})`;
				}
			)
			.replace(/^[ \t]+/gm, "")
			.replace(/ *([,;{}=()]) */g, "$1")
	);
}

export function orbitLayer({
	graph,
	width,
	height,
	bytes,
	layer,
	clock,
	mirror = false,
	alpha = 1,
	base,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	bytes: Buffer;
	layer: number;
	clock: (frame: FrameTime) => ReturnType<typeof orbitTransform>;
	mirror?: boolean;
	alpha?: number;
	base?: number;
}) {
	const lens = orbitLens({ width, height });
	const blend = Number(base !== undefined);
	const aspect = Math.fround(lens.aspect);
	return graph.stage({
		source: orbitSource({ bytes }),
		inputs: {
			u_sourceTexture: layer,
			u_baseTexure: base ?? 0,
			u_maskTexture: 0,
		},
		uniforms: {
			...lens,
			u_mirrorEdge: Number(mirror),
			u_alpha: alpha,
			u_hasTrs: 1,
			u_hasBlend: blend,
			u_hasMatte: 0,
			u_layerType: 0,
			u_hasSourceTexture: 1,
			u_hasBaseTexture: blend,
			u_layerOpacity: 1,
			u_matteMode: 0,
			u_enableMatte: 0,
			u_blendMode: 0,
		},
		clock: (frame) => {
			const transform = clock(frame);
			return [...transform, transform[2] * aspect, transform[3] * aspect];
		},
	});
}
