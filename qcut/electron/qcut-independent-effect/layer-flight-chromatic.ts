import type { FlightPlan } from "./layer-flight.js";
import { layerAnimation } from "./layer-animation.js";
import { fragment } from "./seek-graph.js";
import { cascadeGlow } from "./layer-cascade-glow.js";
import { layerShader, type FrameTime } from "./layer-composition.js";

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
	let layer = graph.place({
		layer: bulged,
		edge: "mirror",
		pose: (f) => ({
			x: 0.5 + ((px(f) - 540) * amount(f)) / 1080,
			y: 0.5 - ((py(f) - 960) * amount(f)) / 1920,
			scale: 1 + ((scale(f) - 100) * amount(f)) / 100,
			angle: angle(f) * amount(f),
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
