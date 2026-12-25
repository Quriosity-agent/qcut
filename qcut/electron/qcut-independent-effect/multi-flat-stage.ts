import {
	layerShader,
	type FrameTime,
	type LayerGraph,
} from "./layer-composition.js";
import type { flatTemplate } from "./multi-flat-track.js";
interface Size {
	width: number;
	height: number;
}
export interface Options extends Size {
	data: unknown;
	speed: number;
	effectId: string;
	textures: readonly Size[];
	shaders?: readonly Buffer[];
}
export interface FlatScene extends Size {
	graph: LayerGraph;
	data: ReturnType<typeof flatTemplate.parse>;
	frame: (f: FrameTime) => number;
	shaders: readonly Buffer[];
	textures: readonly Size[];
}
export function resizeSlot({
	scene,
	src,
	flip = false,
}: {
	scene: FlatScene;
	src: number;
	flip?: boolean;
}) {
	const { graph, width, height } = scene;
	const scale = Math.max(
		width / scene.textures[-src - 1].width,
		height / scene.textures[-src - 1].height
	);
	const tex = scene.textures[-src - 1];
	return graph.stage({
		width,
		height,
		inputs: { src },
		uniforms: {},
		clock: () => [
			(scale * tex.width) / width,
			((flip ? -1 : 1) * scale * tex.height) / height,
		],
		source: layerShader({
			body: `
 uniform sampler2D src;
 void main(){ pixel=texture(src,(vUv-.5)/qClock.xy+.5); }
 `,
		}),
	});
}
export function placeFlat({
	scene,
	src,
	base,
	clock,
}: {
	scene: FlatScene;
	src: number;
	base: number;
	clock: (f: FrameTime) => number[];
}) {
	const { width, height, graph } = scene;
	return graph.stage({
		width,
		height,
		inputs: { src, base },
		uniforms: {},
		clock,
		source: layerShader({
			body: `
 uniform sampler2D src,base;
 void main(){
 vec4 old=${base ? "texture(base,vUv)" : "vec4(0.)"};
 vec4 top=vec4(0.);
 if(qExtra.z>0.){
 vec2 p=inverse(mat2(qClock.xy,qClock.zw))*(gl_FragCoord.xy-qExtra.xy);
 if(all(lessThan(abs(p-.5),vec2(.5))))top=texture(src,p)*qExtra.z;
 }
 pixel=top+old*(1.-top.a);
 }
 `,
		}),
	});
}
