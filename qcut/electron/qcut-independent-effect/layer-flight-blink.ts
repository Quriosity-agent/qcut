import { layerAnimation } from "./layer-animation.js";
import { gaussianPass } from "./layer-blur.js";
import { layerShader } from "./layer-composition.js";
import { softGlow } from "./layer-soft-glow.js";
import type { FlightPlan } from "./layer-flight.js";

export function blinkFocus({
	graph,
	width,
	height,
	animation,
	values,
	stages: [x, y, ...materials],
}: FlightPlan) {
	const track = layerAnimation({ animation });
	const opacity = track({ name: "LumiLayer_32-trs-blend#opacity#number" });
	const lens = gaussianPass({
		graph,
		width,
		height,
		layer: 0,
		x,
		y,
		strength: 12,
		maximum: 12,
	});
	const factor = (9.6 * Math.min(width, height)) / 1080;
	const layer = graph.stage({
		inputs: { lens, original: 0 },
		uniforms: {},
		source: layerShader({
			body: `uniform sampler2D lens,original;
 void main(){
 vec2 uv=abs(mod(vUv+qClock.xy+1.,2.)-1.);
 vec4 p=qClock.z<1.64?texture(lens,uv):texture(original,vUv);
 pixel=mix(p,vec4(0.,0.,0.,1.),qClock.w);
 }`,
		}),
		clock: (f) => {
			const t = (Math.PI * 0.5 * Math.round(f.seconds * 1e6)) / 1e6;
			const dx =
				0.5 * Math.cos(t) + 0.32 * Math.sin(1.5 * t) + 0.18 * Math.cos(2.5 * t);
			const dy =
				0.5 * Math.sin(t) + 0.32 * Math.cos(1.5 * t) + 0.18 * Math.sin(2.5 * t);
			return [
				(dx * factor) / width,
				(dy * factor) / height,
				f.time,
				opacity(f) / 100,
			];
		},
	});
	const glow = softGlow({
		graph,
		width,
		height,
		layer,
		materials,
		threshold: 0.85,
		amount: 50,
		quality: 0.5,
		exposure: 1,
	});
	graph.stage({
		inputs: { layer, glow },
		uniforms: {},
		clock: (f) => [f.time],
		source: layerShader({
			body: `uniform sampler2D layer,glow;
 void main(){pixel=qClock.x>=1.56?texture(glow,vUv):texture(layer,vUv);}`,
		}),
	});
	return { speed: values[0] };
}
