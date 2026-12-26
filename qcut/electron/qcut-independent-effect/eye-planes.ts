import {
	projectFacePlane,
	estimateFaceCamera,
	type FacePropSample,
	type Layout,
} from "./face-prop-transform.js";
import { layerShader, type LayerGraph } from "./layer-composition.js";
import { streamIndex } from "./seek-stream.js";
import { eyeGlow } from "./eye-glow.js";
import { fragment } from "./seek-graph.js";

export const pairedPlanes = `
uniform vec3 planes[6];
vec4 projectedImage(sampler2D art,int start) {
 vec3 pixelPos=vec3(2.*vUv-1.,1.);
 float depth=dot(pixelPos,planes[start+2]);
 if(depth<=0.)return vec4(0.);
 vec2 pos=vec2(dot(pixelPos,planes[start]),dot(pixelPos,planes[start+1]))/depth;
 if(any(greaterThan(abs(pos),vec2(1.))))return vec4(0.);
 return texture(art,vec2(.5)+pos*vec2(.5,-.5));
}
`;

interface Canvas {
	width: number;
	height: number;
}
export function heartPlanes({
	width,
	height,
	sample,
	size,
}: Canvas & { sample: FacePropSample | null; size: number }) {
	const camera = sample && estimateFaceCamera({ width, height, sample });
	if (!camera) return Array<number>(18).fill(0);
	const radius = (0.05 + 0.45 * size) / 0.184;
	const scale: [number, number] = [radius, radius];
	const art: Layout[] = [
		{
			offset: [2.9, 1.2, 2.5],
			scale,
			stretch: true,
			local: [
				[0.99999791, 0.00140184, -0.00152707],
				[-0.00141267, 0.9999737, -0.0071128],
				[0.00151706, 0.00711495, 0.99997352],
			],
		},
		{ offset: [-3.3, 1.1, 2.5], scale, stretch: true },
	];
	return art.flatMap(
		(placement) =>
			projectFacePlane({
				camera,
				width,
				height,
				strip: { width: 156, height: 154 },
				placement,
			}).rows
	);
}
export function heartFrame({
	seconds,
	speed,
}: {
	seconds: number;
	speed: number;
}) {
	// AnimSeq quantizes the source timestamp before applying the Lua rate.
	return streamIndex({
		seconds,
		speed: 0.25 + 0.75 * speed,
		frames: 7,
		fps: 30,
	});
}
export function heartMaterial({
	graph,
	width,
	height,
	shaders,
	controls,
}: Canvas & {
	graph: LayerGraph;
	shaders: Buffer[];
	controls: number[];
}) {
	if (controls.length !== 5 || shaders.length !== 4)
		throw new Error("Incomplete heart material.");
	const [color, size, range, speed, filter] = controls;
	const target = {
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
	};
	let planes: number[] = [];
	const mask = graph.stage({
		...target,
		inputs: { art: -4 },
		uniforms: {},
		samples: [{ name: "planes", width: 3, count: 6, sample: () => planes }],
		source: layerShader({
			body: `
 uniform sampler2D art;
 ${pairedPlanes}
 void main(){
  vec4 left=projectedImage(art,0),right=projectedImage(art,3);
  pixel=right+left*(1.-right.a);
 }`,
		}),
	});
	const { inner, outer } = eyeGlow({
		graph,
		target,
		mask,
		range: Math.max(0.5, range),
		shader: shaders[0],
	});
	// Range first fades in both halos. Only the upper half changes their radius.
	const alpha = Math.min(1, range * 2);
	const output = graph.stage({
		source: fragment({ bytes: shaders[1] }),
		inputs: {
			u_Src: 0,
			u_Lut: -1,
			u_Col1: -2,
			u_Col2: -3,
			u_Eye0: mask,
			u_Eye1: inner,
			u_Eye2: outer,
		},
		uniforms: {
			u_Filter: filter,
			u_Strength: [1, 2 * alpha, 0.7 * alpha],
			u_Offset: color,
			u_AllStrength: 1,
		},
	});
	return {
		output,
		update({
			sample,
			seconds,
		}: {
			sample: FacePropSample | null;
			seconds: number;
		}) {
			planes = heartPlanes({ sample, width, height, size });
			return heartFrame({ seconds, speed });
		},
	};
}
