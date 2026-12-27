import { cameraProjection } from "./face-prop-transform.js";
import { heartEmitter, maxHearts } from "./heart-emitter.js";
import type { HeartRig } from "./heart-scene.js";
import type { LayerGraph } from "./layer-composition.js";
import { sceneFaces } from "./scene-surface.js";

const vertex = `#version 410 core
layout(location=0) in vec2 corner;
layout(location=1) in vec2 slot;
uniform vec4 sprites[${maxHearts * 3}];
out vec2 uv;
flat out float opacity;
void main(){
 vec2 local=corner*2.-1.;
 if(slot.x==0.){
   uv=corner;opacity=-1.;
   gl_Position=vec4(local,0.,1.);
   return;
 }
 int i=(int(slot.x)-1)*3;
 opacity=sprites[i+2].w;
 uv=vec2(corner.x,1.-corner.y);
 vec3 clip=sprites[i].xyz*local.x+sprites[i+1].xyz*local.y+sprites[i+2].xyz;
 gl_Position=opacity>0.?vec4(clip.xy,0.,clip.z):vec4(2.,2.,0.,1.);
}`;
const source = `#version 410 core
in vec2 uv;
flat in float opacity;
out vec4 pixel;
uniform sampler2D original,art;
void main(){
 pixel=opacity<0.?texture(original,uv):texture(art,uv)*opacity;
}`;

export function heartMaterial({
	graph,
	original,
	art,
	rig,
	width,
	height,
}: {
	graph: LayerGraph;
	original: number;
	art: number;
	rig: HeartRig;
	width: number;
	height: number;
}) {
	const [px, py] = cameraProjection({ width, height, verticalFov: true });
	const emit = heartEmitter({ rig, width, height });
	const rows = Array<number>(maxHearts * 12).fill(0);
	graph.stage({
		geometry: sceneFaces({ count: maxHearts + 1 }),
		depthClear: "transparent-premultiplied",
		vertex,
		source,
		inputs: { original, art },
		uniforms: {},
		samples: [
			{ name: "sprites", width: 4, count: maxHearts * 3, sample: () => rows },
		],
	});
	return (frame: Parameters<typeof emit>[0]) => {
		rows.fill(0);
		const hearts = emit(frame);
		for (const [
			slot,
			{
				axes: [a, b],
				position: p,
				opacity,
			},
		] of hearts.entries()) {
			const index = slot * 12;
			rows.splice(
				index,
				12,
				a[0] * px * 2.5,
				a[1] * py * 2.5,
				-a[2] * 2.5,
				0,
				b[0] * px * 2.5,
				b[1] * py * 2.5,
				-b[2] * 2.5,
				0,
				p[0] * px,
				p[1] * py,
				-p[2],
				opacity
			);
		}
		return [0];
	};
}
