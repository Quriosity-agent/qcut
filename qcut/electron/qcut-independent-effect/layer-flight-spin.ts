import { flightTracks } from "./layer-flight-clock.js";
import { deepGlow } from "./layer-footage-glow.js";
import { layerShader } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import type { FlightPlan } from "./layer-flight.js";

export function orbitGlow({
	graph,
	width,
	height,
	animation,
	values,
	stages: [radial, ...stages],
}: FlightPlan) {
	const [speed = 1 / 3] = values;
	const curve = flightTracks({ animation, speed, span: 0.875 - 0.00001 });
	const exposure = curve({ name: "LumiDeepGlow_101-effect1#exposure#number" });
	const strength = curve({ name: "LumiRadialBlur_101-effect0#amount#number" });
	const scale = curve({ name: "LumiLayer_101-trs#scale#vector" });
	const angle = curve({ name: "LumiLayer_101-trs#rotation#number" });
	const layer = graph.stage({
		source: fragment({ bytes: radial, replace: { u_intensity: "qClock.x" } }),
		inputs: { u_inputTexture: 0 },
		uniforms: {
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			u_inverseGammaCorrection: 0,
			u_gamma: 2.2,
			u_center: [0.5, 0.5],
			u_quality: 20,
			u_blurType: 3,
			u_normalizationSample: 50,
			u_sampleScale: 8,
			u_sampleBias: 5,
			u_dither: 0.5,
			u_weightDecay: 1,
			u_borderType: 1,
			u_blurAlpha: 1,
		},
		clock: (f) => [strength(f) / 200],
	});
	const glow = deepGlow({ graph, width, height, layer, stages, exposure });

	// Preserve intermediate RGBA8 rounding when merging placement and source-over.
	graph.stage({
		source: layerShader({
			body: `uniform sampler2D original,glow;
 uniform float aspect;
 void main(){
 vec2 p=(vUv-.5)*vec2(aspect,1.);
 float c=cos(qClock.y),s=sin(qClock.y);
 p=mat2(c,s,-s,c)*p/vec2(aspect,1.)/qClock.x+.5;
 vec2 uv=abs(mod(p-1.,2.)-1.);
 vec4 front=roundEven(texture(glow,uv)*255.)/255.;
 pixel=front+texture(original,vUv)*(1.-front.a);
 }`,
		}),
		inputs: { original: 0, glow },
		uniforms: { aspect: width / height },
		clock: (f) => [scale(f) / 100, (angle(f) * Math.PI) / 180],
	});
	return {};
}
