import {
	layerGraph,
	layerShader,
	type FrameTime,
} from "./layer-composition.js";
import { layerAnimation } from "./layer-animation.js";
import { layerSpeed } from "./layer-session.js";
import { portraitSeconds, type PortraitPassOptions } from "./portrait-pass.js";
import { portraitCutout } from "./portrait-cutout.js";

export function breakoutTracks({
	script,
	values,
}: {
	script: Buffer;
	values: PortraitPassOptions["values"];
}) {
	const read = layerAnimation({ animation: script });
	const scale = read({ name: "LumiLayer_90503-trs#scale#vector", axis: 0 });
	const opacity = read({ name: "LumiLayer_90501-trs-blend#opacity#number" });
	const speed = layerSpeed({ speed: values[0] });
	function time({ seconds }: FrameTime) {
		return { time: Math.min(3, portraitSeconds({ seconds }) * speed) };
	}
	return {
		background: (stamp: FrameTime) => ({ scale: scale(time(stamp)) / 100 }),
		foreground: (stamp: FrameTime) => ({
			scale: scale(time(stamp)) / 100,
			opacity: opacity(time(stamp)) / 100,
		}),
	};
}
export function breakoutGraph({
	width,
	height,
	script,
	values,
	shaders,
}: PortraitPassOptions & { script: Buffer }) {
	const graph = layerGraph({ width, height });
	const tracks = breakoutTracks({ script, values });
	const background = graph.place({ layer: 0, pose: tracks.background });
	const framed = graph.stage({
		source: layerShader({
			body: `
 uniform sampler2D base,frame,bars;
 void main(){
  vec2 uv=vec2(vUv.x,1.-vUv.y);
  float alpha=texture(frame,uv).a;
  float edge=texture(bars,uv).a;
  float opacity=round((alpha+(1.-alpha)*edge)*255.)/255.;
  vec4 scene=texture(base,vUv);
  pixel=vec4(scene.rgb*(1.-opacity),scene.a+(1.-scene.a)*opacity);
 }`,
		}),
		uniforms: {},
		inputs: { base: background, frame: -2, bars: -3 },
	});
	const mask = portraitCutout({
		graph,
		width,
		height,
		bytes: shaders[0],
		threshold: 0.599,
		maskOnly: true,
	});
	const subject = graph.stage({
		source: layerShader({
			body: `
  uniform sampler2D base,mask;
  void main(){pixel=texture(base,vUv)*texture(mask,vUv).r;}`,
		}),
		uniforms: {},
		inputs: { base: 0, mask },
	});
	graph.place({
		layer: subject,
		pose: tracks.foreground,
		over: { background: framed },
	});
	return graph;
}
