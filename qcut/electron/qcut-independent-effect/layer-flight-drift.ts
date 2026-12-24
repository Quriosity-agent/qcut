import { apertureControls, cropSource } from "./layer-flight-viewport.js";
import { layerAnimation } from "./layer-animation.js";
import { blurKernel, referenceSize, resampleBlur } from "./layer-blur.js";
import { cardAxis } from "./layer-cards.js";
import { fragment } from "./seek-graph.js";
import type { FlightPlan } from "./layer-flight.js";
export function defocusDrift({
	graph,
	width,
	height,
	animation,
	values,
	stages: [v, h, iris, tilt, blur],
}: FlightPlan) {
	const track = layerAnimation({ animation });
	const strength = track({ name: "LumiBokehBlur_14-effect0#sample#number" });
	const scale = track({ name: "LumiLayer_14-trs#scale#vector" });
	const angle = track({ name: "LumiLayer_14-trs#rotation#number" });
	const rotation = track({ name: "LumiGeometry_36-effect0#rotation#number" });
	const axis = track({ name: "LumiGeometry_36-effect0#rotationAxis#number" });
	const radius = track({
		name: "LumiDirectionalBlurs_36-effect1#blurIntensity#number",
	});
	const aperture = apertureControls({
		width,
		height,
		strength: strength,
		quality: 0.7,
	});
	const uniforms = { u_baseTexWidth: width, u_baseTexHeight: height };
	const first = graph.stage({
		source: fragment({ bytes: v, replace: { u_sample: "qClock.x" } }),
		inputs: { u_inputTex: 0 },
		uniforms,
		clock: (f) => [aperture.prefilter(f)],
	});
	const second = graph.stage({
		source: fragment({
			bytes: h,
			replace: { u_sample: "qClock.x", u_intensity: "qClock.y" },
		}),
		inputs: { u_inputTex: first, noiseTex: -1, darkFilterTex: -2 },
		uniforms: { ...uniforms, u_darkIns: 2 },
		clock: (f) => [aperture.prefilter(f), aperture.intensity(f)],
	});
	const source = fragment({
		bytes: iris,
		replace: { u_blurSize: "qClock.x", u_intensity: "qClock.y" },
	}).replace("#define v_uv vUv", "#define v_uv (gl_FragCoord.xy/qClock.zw)");
	const lens = graph.stage({
		source: cropSource({ source }),
		inputs: { u_inputTex: second },
		uniforms: {
			...uniforms,
			u_quality: 0.7,
			u_angle: 0,
			u_regionIns: 0.5,
			u_lightIns: 4,
			u_scaleX: 1,
			u_scaleY: 1,
		},
		clock: aperture.clock,
	});
	const expanded = aperture.expand({ graph, layer: lens });
	const moved = graph.place({
		layer: expanded,
		pose: (f) => ({ scale: scale(f) / 100, angle: angle(f) }),
	});
	const layer = graph.stage({
		source: fragment({
			bytes: tilt,
			replace: { u_rotation: "qClock.x", u_rotationAxis: "qClock.y" },
		}),
		inputs: { u_inputTex: moved },
		uniforms: {},
		clock: (f) => [
			(rotation(f) * Math.PI) / 180,
			cardAxis({ degrees: axis(f) }),
		],
	});
	const size = referenceSize({ width, height });
	const plan = { graph, layer, width, height };
	const small = resampleBlur({ ...plan, scale: 0.7 });
	const large = resampleBlur({ ...plan, scale: 0.8 });
	const directionSource = fragment({
		bytes: blur,
		replace: { u_sample: "qClock.x", u_sigma: "qClock.y", u_stepY: "qClock.z" },
	})
		.replace(
			/uniform\s+sampler2D\s+u_inputTexture;/,
			"uniform sampler2D detail,soft;"
		)
		.replaceAll("texture2D(u_inputTexture,", "readFrame(")
		.replace(
			"void main()",
			"vec4 readFrame(vec2 uv){return qClock.w>10.?texture(soft,uv):texture(detail,uv);}\nvoid main()"
		);
	graph.stage({
		source: directionSource,
		inputs: { detail: large.reduced, soft: small.reduced },
		uniforms: {
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			u_spaceDither: 0,
			u_stepX: 0,
			u_borderType: 0,
			u_directionNum: 1,
			u_exposure: 1,
		},
		clock: (f) => {
			const amount = radius(f);
			const { samples } = blurKernel({ amount, direction: true });
			return [
				samples,
				amount / 3000,
				((-amount / 1000 / Math.max(0.00001, samples)) * size) / height,
				amount,
			];
		},
	});
	return { duration: 2.96, speed: values[0] };
}
