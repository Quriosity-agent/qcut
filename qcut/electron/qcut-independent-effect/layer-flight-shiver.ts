import { flightTracks } from "./layer-flight-clock.js";
import type { FrameTime } from "./layer-composition.js";
import { flightExposure } from "./layer-flight-exposure.js";
import { fragment } from "./seek-graph.js";
import type { FlightPlan } from "./layer-flight.js";

function motionSource({ bytes }: { bytes: Buffer }) {
	return fragment({ bytes })
		.replaceAll(/u_rotationFloatVector\[([0-5])\]/g, "pose($1.).w")
		.replaceAll(/u_positionVec2Vector\[([0-5])\]/g, "vec2(0.,pose($1.).x)")
		.replaceAll(/u_scaleVec2Vector\[([0-5])\]/g, "pose($1.).yz")
		.replaceAll(/u_pivotVec2Vector\[([0-5])\]/g, "vec2(0.)")
		.replace(
			"void main()",
			"vec4 pose(float tap){return mix(qExtra,qClock,.75+tap*.1);}\nvoid main()"
		);
}

export function turnShiver({
	width,
	height,
	values,
	animation,
	graph,
	stages: [motion, radial, transform, blend, expose],
}: FlightPlan) {
	const [
		speed = 1 / 3,
		blur = 0.7,
		rotation = 0,
		vertical = 0,
		horizontal = 0,
		light = 0.8,
	] = values;
	const ratio = 1.25 * rotation;
	const distance = Math.max(
		Math.abs(horizontal - 0.5),
		Math.abs(vertical - 0.5)
	);
	const power =
		((distance === 0 ? 1 : (0.5 - distance) * 0.85 + 0.33) * blur) / 140;
	const screen = [width, height, 1 + 1 / width, 1 + 1 / height];
	const curve = flightTracks({ animation, speed });
	const pose = ["", "ae_pre_"].map((prefix) => {
		const base = "lumi_motion_blur_2d_31-effect0#" + prefix;
		const y = curve({ name: base + "position#vector", axis: 1 });
		const scale = curve({ name: base + "scale_x#number" });
		const angle = curve({ name: base + "rotate#number" });
		return (f: FrameTime) => {
			// The first shutter uses the scene scale before the rotation control takes effect.
			const gain = f.seconds === 0 ? 1 : ratio;
			// Setting one scale axis re-applies the gain to both. Previous and current keys arrive in opposite order.
			const value = (scale(f) - 1) * gain;
			return [
				(y(f) - 0.5) * gain,
				1 + value * (prefix ? gain : 1),
				1 + value * (prefix ? 1 : gain),
				angle(f) * gain,
			];
		};
	});
	const shaken = graph.stage({
		source: motionSource({ bytes: motion }),
		inputs: { u_inputImageTexture: 0 },
		uniforms: {
			u_ScreenParams: screen,
			u_mirrorEdge: 1,
			u_minSamples: 2,
			u_maxSamples: 24,
			u_dither: 1,
		},
		clock: (f) => pose.flatMap((p) => p(f)),
	});
	function rotate({
		layer,
		id,
		quality,
	}: {
		layer: number;
		id: number;
		quality: number;
	}) {
		const amount = curve({
			name: "LuaRadialBlur_" + id + "-effect0#amount#number",
		});
		return graph.stage({
			source: fragment({ bytes: radial, replace: { u_intensity: "qClock.x" } }),
			inputs: { u_inputTexture: layer },
			uniforms: {
				u_ScreenParams: screen,
				u_inverseGammaCorrection: 1,
				u_gamma: 2.2,
				u_center: [horizontal, vertical],
				u_quality: quality,
				u_blurType: 3,
				u_normalizationSample: 50,
				u_sampleScale: 15,
				u_sampleBias: 20,
				u_dither: 0,
				u_weightDecay: 1,
				u_borderType: 1,
				u_blurAlpha: 1,
			},
			clock: (f) => [power * amount(f)],
		});
	}
	const base = rotate({ layer: shaken, id: 38, quality: 25 });
	const second = rotate({ layer: base, id: 81, quality: 15 });
	const opacity = curve({ name: "AE_Transform_81-trs#opacity#number" });
	const top = graph.stage({
		source: fragment({ bytes: transform, replace: { alpha: "qClock.x" } }),
		inputs: { inputTex: second },
		uniforms: { mirrorEdge: 0 },
		clock: (f) => [opacity(f) / 100],
	});
	const layer = graph.stage({
		source: fragment({ bytes: blend }),
		inputs: { u_SourceTexture: top, u_BaseTexure: base },
		uniforms: { u_NeedBlend: 1, u_BlendMode: 6, u_layerType: 1 },
	});
	const exposure = curve({ name: "LuaExposure_40-effect0#exposure#number" });
	flightExposure({
		graph,
		layer,
		bytes: expose,
		exposure: (f) => exposure(f) * light * 1.25,
	});
	return {};
}
