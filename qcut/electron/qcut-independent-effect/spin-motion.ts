import { attributeChannels } from "./ae-attributes.js";
import { cameraFade } from "./camera-flash-motion.js";
import type { FaceLensOptions } from "./face-lens.js";
import { layerAnimation } from "./layer-animation.js";
import { layerElapsed } from "./layer-session.js";

export function spinMotion({
	script,
	controller,
	values,
	readFace,
	width,
	height,
}: Pick<
	FaceLensOptions,
	"width" | "height" | "readFace" | "values" | "script"
> & { controller?: Buffer }) {
	const [amount = 0, blur = 1, light = 1, rate] = values;
	const speed = rate === undefined ? 1 : 0.5 + 1.5 * rate;
	const { channel, at } = attributeChannels({
		animation: controller,
		subdivisions: 14,
		fromZero: true,
	});
	const zoom = channel({ name: "ADBE_Scale_0_3" });
	const shutter = channel({ name: "ADBE_IE_4817f0781a347b5a7e5599e_0006_0_2" });
	const roll = [0, 1, 2].map((index) =>
		channel({ name: "ADBE_Rotate_Z_0_" + index })
	);
	const size = channel({ name: "ADBE_Scale_0_0" });
	const layer = layerAnimation({ animation: script });
	const glow = layer({ name: "AdjustGlow_125-effect0#glowIntensity#number" });
	const radial = layer({ name: "LuaRadialBlur_127-effect0#amount#number" });
	return ({ seconds, duration }: { seconds: number; duration: number }) => {
		if (
			!Number.isFinite(seconds) ||
			seconds < 0 ||
			!Number.isFinite(duration) ||
			duration <= 0
		)
			throw new RangeError("Invalid spin camera time.");
		const elapsed = layerElapsed({ seconds, speed: 1 });
		const time = (elapsed * speed) % 3;
		const progress = time / 3;
		const key = at({ progress });
		const fade =
			Math.min(1, elapsed / 0.3) *
			cameraFade({ seconds: elapsed, duration, tail: 0.3 });
		const gain = 1 + amount;
		const scale = ({ value }: { value: number }) =>
			1 + fade * ((gain * value) / 100 - 1);
		// The previous pose is sampled on the composition clock even for 24 and 60 fps footage.
		const pose = ({ t, y }: { t: number; y: number }) => {
			const value = Math.fround(scale({ value: zoom(at({ progress: t })) }));
			return { x: 0, y, scaleX: value, scaleY: value, rotation: 0 };
		};
		const nose = readFace?.()?.points[46];
		const u = nose ? nose.x / width : 0.5;
		const v = nose ? 1 - nose.y / height : 0.5;
		return {
			shutter: {
				anchorX: 0,
				anchorY: 0,
				previous: pose({
					t: Math.max(0, progress - 1 / 90),
					y: Math.fround(0.0781561),
				}),
				current: pose({ t: Math.max(1 / 90, progress), y: 0 }),
				intensity: (shutter(key) * fade) / 100,
				center: -0.25 * fade,
			},
			transform: [
				...roll.map((read) => read(key) * gain * fade),
				1 / scale({ value: Math.max(0.001, size(key)) }),
			],
			blur: radial({ time }) * 2 * blur * fade,
			center: [u, v] as const,
			brightness:
				Math.min(10, Math.max(0, glow({ time }) * light * 1.67)) * fade,
		};
	};
}
