import { fragment } from "./seek-graph.js";
import type { FrameTime, LayerGraph } from "./layer-composition.js";

export const flightProjection =
	"mat4(aspect/depth,0.,0.,0.,0.,1./depth,0.,0.,0.,0.,0.,0.,0.,0.,-1.,5.)";
export function flightLens({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	const aspect = width / height;
	return {
		aspect,
		depth: aspect / Math.tan((Math.fround(39.6) * Math.PI) / 360),
	};
}

function perspective({
	bytes,
	translate,
}: {
	bytes: Buffer;
	translate: boolean;
}) {
	const geometry = translate
		? `
 vec2 size=vec2(pose.z*aspect,pose.w);
 vec3 center=vec3((pose.xy-.5)*vec2(2.*aspect,-2.),-depth);
 mat3 rotation=mat3(1.);
 `
		: `
 vec2 size=vec2(pose.w*aspect,pose.w);
 vec3 center=vec3(0.,0.,-depth);
 vec3 angles=radians(pose.xyz)*vec3(1.,-1.,-1.);
 vec3 c=cos(angles),s=sin(angles);
 mat3 rotation=mat3(1,0,0,0,c.x,s.x,0,-s.x,c.x)*
 mat3(c.y,0,-s.y,0,1,0,s.y,0,c.y)*
 mat3(c.z,s.z,0,-s.z,c.z,0,0,0,1);
 `;
	const view = `
 uniform float aspect,depth,startPhase,shutter;
 mat4 flightView(float tap){
 vec4 pose=mix(qExtra,qClock,startPhase+shutter*tap/5.);
 ${geometry}
 return mat4(vec4(rotation[0]*size.x,0.),vec4(rotation[1]*size.y,0.),vec4(rotation[2],0.),vec4(center,1.));
 }
 #define flightProjection ${flightProjection}
 `;
	const source = fragment({ bytes })
		.replace(
			/uniform mat4 mvMat([0-5]);/g,
			"\n#define mvMat$1 flightView($1.)\n"
		)
		.replace(
			/uniform mat4 pMat([0-5]);/g,
			"\n#define pMat$1 flightProjection\n"
		)
		.replace("#define mvMat0", view + "#define mvMat0");
	if (
		!source.includes("flightView(5.)") ||
		!source.includes("pMat5 flightProjection")
	)
		throw new Error("Invalid camera projection.");
	return source;
}

export function flightCamera({
	graph,
	width,
	height,
	layer,
	bytes,
	translate = false,
	startPhase = 0.75,
	shutter,
	samples = 6,
	clock,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	layer: number;
	bytes: Buffer;
	translate?: boolean;
	startPhase?: number;
	shutter: number;
	samples?: number;
	clock: (frame: FrameTime) => number[];
}) {
	const { aspect, depth } = flightLens({ width, height });
	return graph.stage({
		source: perspective({ bytes, translate }),
		inputs: { inputTex: layer },
		uniforms: {
			aspect,
			depth,
			startPhase,
			shutter,
			alpha: 1,
			mirrorEdge: 1,
			u_dither: 1,
			u_skipSample: Number(shutter < 0.001),
			samples,
		},
		clock,
	});
}
