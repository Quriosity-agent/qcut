import { imagePlanes } from "./plane-sampling.js";
import {
	projectFacePlane,
	storedFaceCamera,
	type FacePropSample,
} from "./face-prop-transform.js";
import { layerShader, type LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { advancedSequenceTime } from "./sequence-motion.js";
import { streamIndex } from "./seek-stream.js";

export function shadowClock({
	seconds,
	frameRate,
}: {
	seconds: number;
	frameRate: number;
}) {
	const time = advancedSequenceTime({ seconds, frameRate });
	return {
		fade: Math.abs(Math.sin(time * 2 * Math.PI)),
		index: streamIndex({ seconds, fps: 16, frames: 4 }),
	};
}
export function shadowMaterial({
	graph,
	width,
	height,
	controls,
	frameRate,
	shaders,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	controls: number[];
	frameRate: number;
	shaders: Buffer[];
}) {
	const [size, hue, vertical] = controls;
	let rows = Array<number>(9).fill(0);
	const art = graph.stage({
		inputs: { mask: -1, base: 0 },
		uniforms: { hue },
		samples: [{ name: "planes", width: 3, count: 3, sample: () => rows }],
		source: layerShader({
			body: `
   ${imagePlanes({ count: 1 })}
   uniform float hue;
   uniform sampler2D mask,base;
   void main(){
    pixel=texture(base,vUv);
    vec4 color=projectedImage(mask,0);
    float angle=hue*6.28318530718;
    float c=cos(angle),s=sin(angle)*.57735;
    vec3 v=vec3(c,-s,s)+(1.-c)*.33333;
    pixel.rgb+=clamp(mat3(v,v.zxy,v.yzx)*color.rgb,0.,1.)*(1.-pixel.rgb);
   }`,
		}),
	});
	graph.stage({
		inputs: { mainTexture: 0, inputTex: art },
		uniforms: {},
		source: fragment({
			bytes: shaders[1],
			replace: { blackSmooth: "qClock.x" },
		}),
		clock: ({ seconds }) => [shadowClock({ seconds, frameRate }).fade],
	});
	return ({
		sample,
		seconds,
	}: {
		sample: FacePropSample | null;
		seconds: number;
	}) => {
		const scale = size * 4 + 3;
		rows = sample?.camera
			? projectFacePlane({
					camera: storedFaceCamera({ matrix: sample.camera }),
					width,
					height,
					strip: { width: 400, height: 400 },
					placement: { offset: [0, vertical - 0.6, 0], scale: [scale, scale] },
				}).rows
			: Array<number>(9).fill(0);
		return [shadowClock({ seconds, frameRate }).index];
	};
}
