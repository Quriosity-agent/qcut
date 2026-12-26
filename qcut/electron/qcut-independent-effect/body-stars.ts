import {
	projectFacePlane,
	estimateFaceCamera,
	type FacePropSample,
} from "./face-prop-transform.js";
import { fragment } from "./seek-graph.js";
import type { layerGraph } from "./layer-composition.js";
export function addStars({
	layer,
	graph,
	width,
	height,
	bytes,
	readFace,
	visible,
}: {
	layer: number;
	graph: ReturnType<typeof layerGraph>;
	width: number;
	height: number;
	bytes: Buffer;
	readFace: () => FacePropSample | null;
	visible: () => boolean;
}) {
	const gl = fragment({ bytes, replace: { _alpha: "1." } })
		.replace("#define uv0 vUv", "vec2 uv0;")
		.replace("void main", "void shade");
	const source =
		gl +
		`
 uniform sampler2D video;
 void main(){
 vec4 base=texture(video,vUv);pixel=base;
 vec3 p=vec3(2.*vUv-1.,1.);
 float depth=dot(vec3(qExtra.zw,1.),p);
 if(depth<=0.||length(qClock.xyz)==0.)return;
 vec2 local=vec2(dot(qClock.xyz,p),dot(vec3(qClock.w,qExtra.xy),p))/depth;
 if(any(greaterThan(abs(local),vec2(1.))))return;
 uv0=vec2(1.,-1.)*local*.5+.5;
 shade();
 pixel=1.-(1.-base)*(1.-roundEven(255.*clamp(pixel,0.,1.))/255.);
 }`;
	let video = layer;
	for (const side of [1, -1]) {
		video = graph.stage({
			source,
			inputs: { video, _MainTex: -3 },
			uniforms: { _Atlas_InnerTex_ST: [1, 1, 0, 0] },
			clock: () => {
				if (!visible()) return [];
				const sample = readFace();
				const camera = sample
					? estimateFaceCamera({ sample, width, height })
					: null;
				if (!camera) return [];
				const { rows } = projectFacePlane({
					width,
					height,
					camera,
					strip: { width: 87, height: 74 },
					placement: {
						offset: [side * 7, -1.5, 0],
						scale: [-side * 5.22, 4.44],
						stretch: true,
					},
				});
				// Divide all coefficients by the ninth so both clock uniforms hold the plane.
				return rows[8] > 0 ? rows.slice(0, 8).map((v) => v / rows[8]) : [];
			},
		});
	}
}
