import { apertureControls, cropSource } from "./layer-flight-viewport.js";
import { flightTracks } from "./layer-flight-clock.js";
import { layerShader } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { flightExposure } from "./layer-flight-exposure.js";
import type { FlightPlan } from "./layer-flight.js";

const quality = 0.489888;
function polygonSource({ bytes }: { bytes: Buffer }) {
	return fragment({
		bytes,
		replace: { u_blurSize: "qClock.x", u_intensity: "qClock.y" },
	})
		.replace(
			/uniform vec2 u_posVec\[10\];[\s\S]*?mat2 rot2/,
			`
uniform float aperture;
vec2 getPos(int corner){
 float angle=6.28318530718*float(corner%4)/4.06;
 vec2 p=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*qExtra.xy;
 return p*vec2(aperture,1.);
}
mat2 rot2`
		)
		.replace("u_posVec[0]", "getPos(0)")
		.replace(
			"blur(u_inputTex, uv0,",
			"blur(u_inputTex, gl_FragCoord.xy/qClock.zw,"
		);
}
export function bokehOpening({
	kind,
	graph,
	width,
	height,
	values,
	animation,
	stages: [x, y, polygon, expose, saturation],
}: FlightPlan) {
	const vertical = kind === "vertical-bokeh";
	const [blur = 1 / 1.14, second, third, fourth, fifth] = values;
	const brightness = vertical ? (second ?? 1 / 3) * 3 : (fifth ?? 1 / 6) * 6;
	const size = vertical ? (fourth ?? 1 / 3) * 3 : (third ?? 0.4) * 2.5;
	const shift = (third ?? 0.25) * 4;
	const rotation = (second ?? 0.5) * 2;
	const color = (fourth ?? 0.25) * 4;
	const curve = flightTracks({ animation, span: 3 - 0.00001 });
	const base = vertical ? 412 : 432;
	const strength = curve({
		name: "LumiBokehBlur_" + base + "-effect0#sample#number",
	});
	const angle = vertical
		? () => 120
		: curve({ name: "LumiBokehBlur_432-effect0#angle#number" });
	const opacity = curve({
		name: "LumiLayer_" + base + "-trs-blend#opacity#number",
	});
	const exposure = curve({
		name: "LumiExposure_" + (base + 1) + "-effect0#exposure#number",
	});
	const scale = curve({
		name: "LumiMotionBlur2D_" + (base + 3) + "-effect0#scale_x#number",
	});
	const offset = vertical
		? curve({ name: "LumiMotionBlur2D_415-effect0#position#vector", axis: 1 })
		: () => 0.5;
	const aperture = apertureControls({
		width,
		height,
		strength: (frame) => strength(frame) * blur * 1.14,
		quality,
	});
	const uniforms = { u_baseTexWidth: width, u_baseTexHeight: height };
	let layer = 0;
	if (!vertical) {
		const amount = curve({
			name: "LumiSaturation_449-effect0#saturationIntensity#number",
		});
		layer = graph.stage({
			source: fragment({
				bytes: saturation,
				replace: { u_intensity: "qClock.x" },
			}),
			inputs: { u_inputTexture: layer },
			uniforms: {},
			clock: (f) => [1 + Math.min(1, color * amount(f))],
		});
	}
	const original = layer;
	for (const bytes of [y, x])
		layer = graph.stage({
			source: fragment({ bytes, replace: { u_sample: "qClock.x" } }),
			inputs: { u_inputTex: layer },
			uniforms,
			clock: (f) => [aperture.prefilter(f)],
		});
	layer = graph.stage({
		source: cropSource({ source: polygonSource({ bytes: polygon }) }),
		inputs: { u_inputTex: layer },
		uniforms: {
			...uniforms,
			u_quality: quality,
			u_regionIns: 1,
			u_lightIns: 2,
			u_lineNum: 4,
			aperture: vertical ? 0 : 1,
		},
		clock: (f) => {
			const radians = (angle(f) * (vertical ? 1 : rotation) * Math.PI) / 180;
			return [
				...aperture.clock(f),
				11 * Math.sin(radians),
				11 * Math.cos(radians),
			];
		},
	});
	layer = aperture.expand({ graph, layer });
	layer = graph.stage({
		source: layerShader({
			body: `uniform sampler2D sharp,blurred;
 void main(){pixel=mix(texture(sharp,vUv),texture(blurred,vUv),qClock.x);}`,
		}),
		inputs: { sharp: original, blurred: layer },
		uniforms: {},
		clock: (f) => [opacity(f) / 100],
	});
	layer = flightExposure({
		graph,
		bytes: expose,
		layer,
		exposure: (f) => exposure(f) * brightness,
	});
	graph.place({
		layer,
		edge: "mirror",
		pose: (f) => {
			const zoom = 1 + (scale(f) - 1) * size;
			return {
				scaleX: zoom,
				scaleY: vertical ? 1 : zoom,
				y: 0.5 + shift * (offset(f) - 0.5),
			};
		},
	});
	return {};
}
