import { flightTracks } from "./layer-flight-clock.js";
import { deepGlow } from "./layer-footage-glow.js";
import { flightLens, flightProjection } from "./layer-flight-camera.js";
import { fragment } from "./seek-graph.js";
import type { FlightPlan } from "./layer-flight.js";

// Preserve the material’s triangle intersections and mirrored fallback along the shared diagonal.
function orbitSource({ bytes }: { bytes: Buffer }) {
	const view = `
 uniform float aspect,depth;
 mat4 orbitView(){
  float c=cos(qClock.y),s=-sin(qClock.y);
  vec2 size=qClock.x*vec2(aspect,1.);
  return mat4(vec4(c,s,0.,0.)*size.x,vec4(-s,c,0.,0.)*size.y,vec4(0.,0.,1.,0.),vec4(0.,0.,-depth,1.));
 }
 #define u_mvMat orbitView()
 #define u_pMat ${flightProjection}
`;
	const shader = fragment({ bytes });
	if (
		!shader.includes("uniform mat4 u_mvMat;") ||
		!shader.includes("uniform mat4 u_pMat;")
	)
		throw new Error("Invalid orbit projection.");
	return shader
		.replace("uniform mat4 u_mvMat;", view)
		.replace("uniform mat4 u_pMat;", "");
}

export function orbitGlow({
	graph,
	width,
	height,
	animation,
	values,
	stages: [radial, transform, ...stages],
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

	graph.stage({
		source: orbitSource({ bytes: transform }),
		inputs: { u_sourceTexture: glow, u_baseTexure: 0, u_maskTexture: 0 },
		uniforms: {
			...flightLens({ width, height }),
			u_mirrorEdge: 1,
			u_alpha: 1,
			u_hasTrs: 1,
			u_hasBlend: 0,
			u_hasMatte: 0,
			u_layerType: 0,
			u_hasSourceTexture: 1,
			u_hasBaseTexture: 0,
			u_layerOpacity: 1,
			u_matteMode: 0,
			u_enableMatte: 0,
			u_blendMode: 0,
		},
		clock: (f) => [scale(f) / 100, (angle(f) * Math.PI) / 180],
	});
	return {};
}
