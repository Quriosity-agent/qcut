import { cameraClock } from "./camera-flash-motion.js";
import { seekSeconds } from "./effect-clock.js";
import { layerAnimation } from "./layer-animation.js";

export interface DisturbanceSettings {
	script: Buffer;
	values: readonly (number | undefined)[];
}
export function disturbanceMotion({ script, values }: DisturbanceSettings) {
	if (values.some((v) => v !== undefined && !(v >= 0 && v <= 1)))
		throw new RangeError("Invalid disturbance controls.");
	const [rate, distortion = 0.5, luminance = 0.5, color = 0.5, intensity = 1] =
		values;
	const speed = rate === undefined ? 1 : 0.5 + 1.5 * rate;
	const track = layerAnimation({ animation: script, subdivisions: 10 });
	const opacity = track({
		name: "LumiPortraitEraser_31-effect0#opacity#number",
	});
	const bend = track({ name: "LumiWarp_31-effect1#bend#number" });
	const scale = track({ name: "LumiLayer_31-trs#scale#vector" });
	const sequence = track({
		name: "LumiAnimSeqLoadAndCrop_129-effect0#seqTime#number",
	});
	const refract = track({
		name: "LumiCaustics_66-effect0#surfaceRefract#number",
	});
	const exposure = track({ name: "LumiDeepGlow_66-effect1#exposure#number" });
	const global = track({
		name: "LumiBCC_Prism_146-effect0#globalTransform#number",
	});
	const start = track({ name: "LumiBCC_Prism_146-effect0#scaleStart#number" });
	const end = track({ name: "LumiBCC_Prism_146-effect0#scaleEnd#number" });
	const state = cameraClock({
		evaluate: ({ seconds }) => {
			const time = (seekSeconds({ seconds }) * speed) % 2.06666666666667;
			const frame = { time };
			return {
				opacity: opacity(frame) * intensity,
				bend: bend(frame) / 100,
				scale: scale(frame) / 100,
				active: time >= 11 / 30 && time < 52 / 30,
				index: Math.min(
					39,
					Math.max(0, Math.floor(sequence(frame) * 30 + 0.5))
				),
				refract: (refract(frame) - 1) * 10 * distortion,
				exposure: exposure(frame) * 2 * luminance,
				prism: [global(frame) / 100, start(frame) / 100, end(frame) / 100],
			};
		},
	});
	return { state, weight: Math.sqrt(2 * color) };
}
