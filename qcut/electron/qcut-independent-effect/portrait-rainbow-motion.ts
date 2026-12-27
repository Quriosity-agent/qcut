import { cameraClock } from "./camera-flash-motion.js";
import { seekSeconds } from "./effect-clock.js";
import { layerAnimation } from "./layer-animation.js";

export interface RainbowSettings {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	script: Buffer;
}

export function rainbowControls({ values }: Pick<RainbowSettings, "values">) {
	if (values.some((v) => v !== undefined && !(v >= 0 && v <= 1)))
		throw new RangeError("Invalid rainbow controls.");
	const [
		distortion = 0.5,
		strength = 0.4,
		light = 0,
		size = 0.8,
		color = 1,
		speed,
	] = values;
	return {
		distortion: 0.6 * distortion,
		strength,
		light: 8 * light,
		size: size * 50,
		color,
		speed: speed === undefined ? 1 : 0.5 + 1.5 * speed,
	};
}

export function rainbowMotion({
	width,
	height,
	script,
	controls,
}: Omit<RainbowSettings, "values"> & {
	controls: ReturnType<typeof rainbowControls>;
}) {
	const track = layerAnimation({
		animation: script,
		trackTable: "ae_attribute",
		subdivisions: 14,
		endpointsOnly: true,
	});
	const shift = track({ name: "ADBE_Position_3_4" });
	const other = track({ name: "ADBE_Position_2_2" });
	const blur = track({ name: "ADBE_Motion_Blur_0002_1_1" });
	const x = track({ name: "ADBE_Position_0_0" });
	const y = track({ name: "ADBE_Position_0_0", axis: 1 });
	const scale = track({ name: "ADBE_Scale_0_1", axis: 1 });
	const { speed, strength } = controls;
	return cameraClock({
		evaluate: ({ seconds, duration }) => {
			const elapsed = seekSeconds({ seconds });
			const progress = Math.min(1, (elapsed * speed) / 2);
			const now = { time: 89.00009 * progress };
			// The 200 ms preroll counts toward the three-second minimum only.
			const period = Math.max(2.8, duration);
			const fade = Math.max(
				0,
				Math.min(1, (period - elapsed) / Math.min(0.3, 0.1 * period))
			);
			const move = strength < 0.05 ? 0 : 1 / 1080;
			const samples = Math.max(0, blur(now));
			const ratio = 1 - samples / 444;
			return {
				fade,
				wave: (elapsed * speed) / 10,
				hue: elapsed - Math.floor(elapsed),
				move: [(shift(now) - 540) * move, (other(now) - 540) * move],
				motion: [
					Math.floor(samples),
					0,
					0,
					0,
					0,
					0,
					Math.max(1, Math.floor(width * ratio)),
					Math.max(1, Math.floor(height * ratio)),
				],
				transform: [
					((x(now) - 540) * strength * 2.5) / 1080,
					((960 - y(now)) * strength * 2.5) / 1920,
					scale(now) / 100,
					Math.max(0, Math.min(1, progress * 10 - 1)),
				],
			};
		},
	});
}
