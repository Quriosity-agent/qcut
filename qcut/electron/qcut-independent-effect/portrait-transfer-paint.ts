import { makeupBlendShader } from "./face-booth-paint.js";
import { faceSurfaceVertex, type faceGeometry } from "./tint-surface.js";
import { layerShader, type LayerGraph } from "./layer-composition.js";

export interface CartoonAttributes {
	trackId: number;
	gender: -1 | 1 | 2;
	expType: number;
}

export function cartoonOpacity() {
	let last: CartoonAttributes | undefined;
	let lastSeconds = 0;
	let gain = 0.5;
	return ({
		attributes,
		seconds,
	}: {
		attributes?: CartoonAttributes;
		seconds: number;
	}) => {
		if (!attributes) {
			last = undefined;
			gain = 0.5;
			return [0, 0, 0];
		}
		if (!last || attributes.trackId !== last.trackId || seconds < lastSeconds) {
			gain = 0.5;
			last = attributes;
			lastSeconds = seconds;
		}
		const step = (seconds - lastSeconds) * 3.33;
		lastSeconds = seconds;
		const excited = attributes.expType === 3;
		gain = Math.max(0.5, Math.min(1, gain + (excited ? step : -step)));
		return [last.gender, 0.8, 0.8 * gain];
	};
}

export function cartoonPaint({
	graph,
	base,
	width,
	height,
	geometry,
	clock,
	firstArt,
	surface,
}: {
	graph: LayerGraph;
	base: number;
	width: number;
	height: number;
	geometry: ReturnType<typeof faceGeometry>;
	clock: () => number[];
	firstArt: number;
	surface: number;
}) {
	const top = graph.stage({
		vertex: faceSurfaceVertex,
		geometry,
		clock,
		depthClear: "transparent-replace",
		inputs: {
			base,
			surface,
			blush0: firstArt,
			shade0: firstArt - 1,
			blush1: firstArt - 2,
			shade1: firstArt - 3,
		},
		uniforms: { canvas: [width, height], opacity: 1 },
		source: layerShader({
			body: `${makeupBlendShader}
  uniform sampler2D blush0,shade0,blush1,shade1;
  void main(){
    if(qClock.y==0.)discard;
    pixel=texture(base,gl_FragCoord.xy/canvas);
    vec2 uv=vec2(vUv.x,1.-vUv.y);
    vec4 shade=qClock.x==1.?texture(shade1,uv):texture(shade0,uv);
    vec4 blush=qClock.x==1.?texture(blush1,uv):texture(blush0,uv);
    applyArt(shade,qClock.y,1);
    applyArt(blush,qClock.z,0);
  }`,
		}),
	});
	return graph.stage({
		inputs: { base, top },
		uniforms: {},
		source: layerShader({
			body: `
 uniform sampler2D base,top;
 void main(){
    pixel=texture(top,vUv);
    if(pixel.a==0.)pixel=texture(base,vUv);
 }`,
		}),
	});
}
