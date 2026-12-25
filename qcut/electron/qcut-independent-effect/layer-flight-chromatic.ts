import { orbitLens, orbitTransform } from "./layer-orbit.js";
import type { FlightPlan } from "./layer-flight.js";
import { layerAnimation } from "./layer-animation.js";
import { fragment } from "./seek-graph.js";
import { cascadeGlow } from "./layer-cascade-glow.js";
import { layerShader, type FrameTime } from "./layer-composition.js";

function shakeMatrix({
	lens: {
		aspect,
		depth,
		rayScale: [rx, ry],
	},
	x,
	y,
	scale,
	angle,
	strength,
}: {
	lens: ReturnType<typeof orbitLens>;
	x: number;
	y: number;
	scale: number;
	angle: number;
	strength: number;
}) {
	const f = Math.fround;
	const [, , c, s] = orbitTransform({
		scale: 100 + (f(scale) - 100) * strength,
		angle: f(angle) * strength,
	});
	const tx = f(((f(x) - 540) / 540) * aspect * strength);
	const ty = f(((960 - f(y)) / 960) * strength);
	return [
		f(c * f(aspect)) / rx,
		-s / rx,
		f(s * f(aspect)) / ry,
		c / ry,
		tx / rx,
		ty / ry,
		0,
		depth,
	];
}

export function chromaticFlight({
	graph,
	width,
	height,
	animation,
	values: [strength = 0.5, speed, light = 1, hue = 0, range = 0.5],
	stages: [bulge, tint, ...material],
}: FlightPlan) {
	const read = layerAnimation({ animation });
	// The release clock runs to at least the three-second composition duration.
	const fade = ({ duration, seconds }: FrameTime) =>
		Math.max(0, Math.min(1, (Math.max(3, duration) - seconds) * 5));
	const amount = (f: FrameTime) => 2 * strength * fade(f);
	const heightChannel = read({
		name: "LumiBulge_79-effect0#bulge_height#number",
	});
	const px = read({ name: "LumiLayerTransform_79-trs#position#vector" });
	const py = read({
		name: "LumiLayerTransform_79-trs#position#vector",
		axis: 1,
	});
	const scale = read({ name: "LumiLayerTransform_79-trs#scale#vector" });
	const angle = read({ name: "LumiLayerTransform_79-trs#rotation#number" });
	const exposure = read({ name: "LumiDeepGlow_17-effect0#exposure#number" });
	const intensity = read({
		name: "LumiDeepGlow_17-effect0#glowIntensity#number",
	});
	const bulged = graph.stage({
		source: fragment({ bytes: bulge, replace: { bulge_height: "qClock.x" } }),
		inputs: { mainTex: 0 },
		uniforms: {
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			bulge_radius: [1, 1],
			bulge_center: [0, 0],
			cone_radius: 0,
			pinning: 0,
		},
		clock: (f) => [heightChannel(f) * amount(f)],
	});
	const lens = orbitLens({ width, height });
	// Interpolate the mirrored plane before applying the hard glow threshold.
	let layer = graph.stage({
		vertex: `#version 410 core
uniform vec4 qClock,qExtra;
out vec2 vUv;
void main(){
 vec2 p = (vec2(1-(gl_VertexID&1),gl_VertexID>>1)*2.-1.)*10.;
 vUv = .5+p*.5;
 gl_Position=vec4(dot(p,qClock.xy)+qExtra.x,dot(p,qClock.zw)+qExtra.y,qExtra.zw);
}`,
		source: layerShader({
			body: `uniform sampler2D layer;
void main(){
 pixel=texture(layer,abs(mod(vUv-1.,2.)-1.));
}`,
		}),
		inputs: { layer: bulged },
		uniforms: {},
		clock: (f) =>
			shakeMatrix({
				lens,
				x: px(f),
				y: py(f),
				scale: scale(f),
				angle: angle(f),
				strength: amount(f),
			}),
	});

	// The native Metal pass tints the two solids with opacity only. The range slider still scales opacity.
	for (const id of [21, 25]) {
		const opacity = read({
			name: "LumiLayerTransform_" + id + "-trs#opacity#number",
		});
		const color = graph.stage({
			width: 1,
			height: 1,
			source: fragment({ bytes: tint, replace: { alpha: "qClock.x" } }),
			inputs: { inputTex: id === 21 ? -1 : -2 },
			uniforms: { HIns: hue, SIns: 2 * range, isColor: 0, mirrorEdge: 0 },
			clock: (f) => [(opacity(f) * light * (0.75 + range) * fade(f)) / 100],
		});
		layer = graph.stage({
			source: layerShader({
				body: `
 uniform sampler2D base,tint;
 void main(){
 vec4 b=texture(base,vUv),t=texture(tint,vUv);
 vec3 c=b.rgb/max(.00001,b.a),d=t.rgb/max(.00001,t.a);
 vec3 mixed=mix(2.*c*d,1.-2.*(1.-c)*(1.-d),step(.5,c));
 pixel=vec4(b.rgb*(1.-t.a)+t.rgb*(1.-b.a)+mixed*(t.a*b.a),b.a*(1.-t.a)+t.a);
 }`,
			}),
			inputs: { base: layer, tint: color },
			uniforms: {},
		});
	}
	cascadeGlow({
		graph,
		width,
		height,
		layer,
		material,
		radius: 118,
		gamma: 2.1722,
		threshold: 0.63,
		smooth: 0.84,
		exposure: (f) => exposure(f) * light * fade(f),
		intensity,
	});
	return { duration: 3, speed };
}
