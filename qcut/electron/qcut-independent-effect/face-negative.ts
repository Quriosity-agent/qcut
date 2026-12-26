import {
	projectFacePlane,
	estimateFaceCamera,
	type Layout,
	type FacePropSample,
} from "./face-prop-transform.js";
import { layerShader, type LayerGraph } from "./layer-composition.js";
import { seekFaceTime } from "./seek-face.js";
import { streamIndex } from "./seek-stream.js";

const poses: readonly Layout[] = [
	{ scale: [15.98, 15.98], offset: [-0.2, 0.9, -8.6] },
	{ scale: [4.7, 14.3], offset: [4.3, 0.1, 0] },
	{ scale: [14.8, 5.1], offset: [0.3, 2.8, -5.5] },
	{ scale: [4.7, 14.3], offset: [-4.3, 0.1, 0] },
	{ scale: [13.2, 4.4], offset: [0.3, -7.8, 0] },
];

export function negativeFrame({
	seconds,
	speed,
}: {
	seconds: number;
	speed: number;
}) {
	const time = seekFaceTime({ seconds });
	return {
		pose: Math.floor(time * (3.1968 + speed * 4.8)) % poses.length,
		// The lookup sequence starts during detector preroll. The transform starts at the cut.
		lookup: streamIndex({
			seconds: seconds + 0.2,
			fps: 12 * (1 + 1.5 * speed),
			frames: 4,
		}),
	};
}

export function negativeMaterial({
	graph,
	width,
	height,
	controls,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	controls: number[];
}) {
	const [size, speed] = controls;
	let rows = Array<number>(9).fill(0);
	graph.stage({
		inputs: { base: 0, c0: -1, c1: -2, c2: -3, c3: -4 },
		uniforms: {},
		samples: [{ name: "plane", width: 3, count: 3, sample: () => rows }],
		clock: ({ seconds }) => [negativeFrame({ seconds, speed }).lookup],
		source: layerShader({
			body: `
 uniform vec3 plane[3];
 uniform sampler2D base,c0,c1,c2,c3;
 vec4 lookup(vec2 uv){
   if(qClock.x<.5)return texture(c0,uv);
   if(qClock.x<1.5)return texture(c1,uv);
   if(qClock.x<2.5)return texture(c2,uv);
   return texture(c3,uv);
 }
 void main(){
   pixel=texture(base,vUv);
   vec3 p=vec3(2.*vUv-1.,1.);
   float depth=dot(plane[2],p);
   if(depth<=0.)return;
   vec2 local=abs(vec2(dot(plane[0],p),dot(plane[1],p))/depth)*.5+.5;
   vec2 edge=1.-smoothstep(vec2(.888),vec2(.9),local);
   if(edge.x*edge.y<=0.)return;
   vec4 art=lookup(pixel.rg)*edge.x*edge.y;
   pixel=art+pixel*(1.-art.a);
 }`,
		}),
	});
	return ({
		sample,
		seconds,
	}: {
		sample: FacePropSample | null;
		seconds: number;
	}) => {
		const camera = sample && estimateFaceCamera({ width, height, sample });
		const { pose } = negativeFrame({ seconds, speed });
		rows = camera
			? projectFacePlane({
					width,
					height,
					camera,
					strip: { width: 1, height: 1 },
					placement: {
						...poses[pose],
						size: size + 0.5,
						space: "roll",
						stretch: true,
					},
				}).rows
			: Array<number>(9).fill(0);
		return [];
	};
}
