import { table, readAnimationLiteral } from "./animation-literal.js";
import { cameraClock } from "./camera-flash-motion.js";
import { seekSeconds } from "./effect-clock.js";
import { layerChannels } from "./layer-animation.js";
import { silhouetteBounds } from "./portrait-bounds.js";
import type { ShadowOptions } from "./portrait-shadow-motion.js";

export function vortexControls({ values }: Pick<ShadowOptions, "values">) {
	if (values.some((v) => v !== undefined && !(v >= 0 && v <= 1)))
		throw new RangeError("Invalid vortex controls.");
	const [speed, count, blur, rotate, light, position, distortion] = values;
	const amount = ({
		value,
		multiplier = 1.5,
	}: {
		value: number | undefined;
		multiplier?: number;
	}) => (value === undefined ? 1 : value * multiplier);
	return {
		duration: Math.fround(1.83) / (speed === undefined ? 1 : 0.33 + 2 * speed),
		copies: count === undefined ? 10 : Math.floor(count * 50),
		blur: amount({ value: blur }),
		rotate: amount({ value: rotate }),
		light: amount({ value: light }),
		position: amount({ value: position, multiplier: 3 }),
		distortion: amount({ value: distortion }),
	};
}

export function vortexMotion({
	script,
	readMask,
	controls,
}: Pick<ShadowOptions, "script" | "readMask"> & {
	controls: ReturnType<typeof vortexControls>;
}) {
	const text = script
		.toString("utf8")
		.replace(/\bAEData\.(\w+)\s*=/g, "local $1 =");
	const channels = ({ name }: { name: string }) =>
		layerChannels({
			tracks: table(readAnimationLiteral({ text, name })),
			subdivisions: 14,
			endpointsOnly: true,
		});
	const copies = channels({ name: "fenshenData" });
	const spiral = channels({ name: "fenshenUpData" });
	const camera = channels({ name: "finalData" });
	const rotation = copies({ name: "ADBE_Rotate_Z_0_0" });
	const twist = copies({ name: "ADBE_WRPMESH_0003_1_4" });
	const radial = copies({ name: "ADBE_Radial_Blur_0001_0_0" });
	const exposure = "ADBE_IE_5a1ff1b7caffac514aaba44-0001_0_";
	const backLight = copies({ name: exposure + "2" });
	const softness = copies({ name: "ADBE_IE_f27e10b94d011bf31c57ec1-0002_0_3" });
	const fov = spiral({ name: "ADBE_Optics_Compensation_0001_2_4" });
	const alpha = spiral({ name: "ADBE_Opacity_2_5" });
	const subjectLight = spiral({ name: exposure + "0" });
	const spin = spiral({ name: "BCC3Spiral_Blur_0803_0_0" });
	const length = spiral({ name: "BCC3Spiral_Blur_0806_0_1" });
	const wholeLight = camera({ name: exposure + "0" });
	const direction = camera({ name: "ADBE_Motion_Blur_0001_1_1" });
	const distance = camera({ name: "ADBE_Motion_Blur_0002_1_2" });
	const blur = camera({ name: "ADBE_Gaussian_Blur_2_0001_1_3" });
	const x = camera({ name: "ADBE_Position_2_4" });
	const y = camera({ name: "ADBE_Position_2_4", axis: 1 });
	const zoom = camera({ name: "ADBE_Scale_2_5" });
	const { duration, light, position } = controls;
	return cameraClock({
		evaluate: ({ seconds }) => {
			// The opening frame still carries the host's 200 ms preroll.
			const elapsed = (seconds === 0 ? 0.2 : seekSeconds({ seconds })) % 3;
			const progress =
				elapsed > duration ? 0.9999 : (elapsed % duration) / duration;
			const now = { time: progress * 55 };
			const bounds = silhouetteBounds({ ...readMask(), margin: 0 });
			const cx = bounds ? bounds.x + bounds.width / 2 : 0.5;
			const cy = bounds ? 1 - bounds.y - bounds.height / 2 : 0.5;
			return {
				copies: [(rotation(now) * 360) / Math.fround(322.73), cx, cy],
				twist: twist(now) * 0.015 * controls.distortion,
				radial: radial(now) * 0.6,
				backLight: backLight(now) * light,
				softness: Math.floor(softness(now)),
				fov: fov(now) / 1.5,
				mix: [alpha(now) / 100, subjectLight(now)],
				spiral: [
					((length(now) * Math.fround(0.219)) / 10) * controls.blur,
					((spin(now) * Math.fround(0.908)) / 38) * controls.rotate,
				],
				wholeLight: wholeLight(now) * light,
				direction: direction(now),
				distance: Math.floor(distance(now) * position),
				blur: blur(now) * position,
				camera: [
					(x(now) / 1080 - 0.5) * position,
					(y(now) / 1920 - 0.5) * position,
					1 + (zoom(now) / 100 - 1) * position,
				],
			};
		},
	});
}
