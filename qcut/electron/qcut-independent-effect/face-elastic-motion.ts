import {
	cameraClock,
	cameraFade,
	cameraTracks,
	type FlashControls,
} from "./camera-flash-motion.js";
import { seekSeconds } from "./effect-clock.js";

export function elasticMotion(options: FlashControls) {
	const animation = Buffer.from(
		options.animation
			?.toString("utf8")
			.replace(/\bself\.AE\s*=\s*\{/, "local AE = {") ?? ""
	);
	const { curves } = cameraTracks({ ...options, animation });
	const [position, smear, size, count, evolution, scale, brightness, exposure] =
		curves({
			name: "AE",
			tracks: [
				"ADBE Position_3",
				"ADBE Motion Blur-0002_3",
				"ADBE IE-92959d1fb849aa97f8ff858-0001_2",
				"ADBE IE-92959d1fb849aa97f8ff858-0002_3",
				"ADBE IE-92959d1fb849aa97f8ff858-0004_5",
				"ADBE Geometry2-0003_15",
				"ADBE IE-4b0df5c7b7f7374f12ba496-0003_14",
				"ADBE IE-5a1ff1b7caffac514aaba44-0001_21",
			],
		});
	const [
		speed = 0.333333333333333,
		shape = 0.7,
		light = 0.75,
		range = 0.59,
		motion = 0.6,
		blur = 1,
	] = options.values;
	const unit = 720 / Math.min(options.width, options.height);
	const vw = options.width * unit,
		vh = options.height * unit;
	return cameraClock({
		evaluate: ({ seconds, duration }) => {
			const elapsed = seekSeconds({ seconds });
			const fade = cameraFade({ seconds: elapsed, duration, tail: 0.3 });
			const point = { seconds: (elapsed * (0.5 + 1.5 * speed)) % 3 };
			const amplitude = (fade * motion) / 0.6;
			const energy = (fade * light) / 0.75;
			const [x, y] = position(point);
			return {
				translate: [((360 - x) * amplitude) / vw, ((y - 640) * amplitude) / vh],
				step: (smear(point)[0] * fade * blur) / (8 * vw),
				field: [
					count(point)[0],
					((fade * shape) / 0.7) * (size(point)[0] * 0.01 + 1) - 1,
					Math.abs(evolution(point)[0]) / 36,
				],
				stretch: 1 + (scale(point)[0] * 0.01 - 1) * amplitude,
				threshold: range * fade,
				brightness: brightness(point)[0] * energy,
				exposure: exposure(point)[0] * energy,
			};
		},
	});
}
