import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import { list, table, readAnimationLiteral } from "./animation-literal.js";
import { cameraClock } from "./camera-flash-motion.js";
import { seekSeconds } from "./effect-clock.js";
import { layerChannels } from "./layer-animation.js";
import { silhouetteBounds } from "./portrait-bounds.js";

export interface LiquidSettings {
	frameRate: number;
	controller?: Buffer;
	values: readonly (number | undefined)[];
	readMask: () => SkinMaskFrame;
}
export function liquidTracks({
	controller,
}: Pick<LiquidSettings, "controller">) {
	if (!controller) throw new Error("Missing liquid animation.");
	const text = controller
		.toString("utf8")
		.replace(/\bdata\.ae_attribute\s*=/, "local ae_attribute =");
	const tracks = table(readAnimationLiteral({ text, name: "ae_attribute" }));
	// This timeline shares the first four handles across all axes, even on 12-value scale keys.
	for (const track of Object.values(tracks)) {
		for (const entry of list(track)) {
			const parts = list(entry);
			const handles = list(parts[0]);
			if (handles.length === 12) parts[0] = handles.slice(0, 4);
		}
	}
	return layerChannels({ tracks, subdivisions: 14, endpointsOnly: true });
}

export function liquidMotion({
	controller,
	frameRate,
	readMask,
	values,
}: LiquidSettings) {
	const [, speed] = values;
	const track = liquidTracks({ controller });
	const radius = track({ name: "CC_Mr_Mercury_RadiusX" });
	const lightHeight = track({ name: "CC_Mr_Mercury_LightHeight" });
	const lightX = track({ name: "CC_Mr_Mercury_LightPosition" });
	const lightY = track({ name: "CC_Mr_Mercury_LightPosition", axis: 1 });
	const black = track({ name: "BCC_Mr_Mercury_Scale" });
	const whiteA = track({ name: "WCC_Mr_Mercury_Scale_1" });
	const whiteB = track({ name: "WCC_Mr_Mercury_Scale_2" });
	const opacity = track({ name: "Matting_Opacity" });
	const scale = track({ name: "Matting_Scale" });
	const blur = track({ name: "Matting_Gaussian_Blur_Amount" });
	const threshold = track({ name: "Glow_Threshold" });
	const power = track({ name: "Glow_Intensity" });
	const x = track({ name: "Position" });
	const y = track({ name: "Position", axis: 1 });
	const angle = track({ name: "Rotate_Z" });
	const zoom = track({ name: "Scale" });
	return cameraClock({
		evaluate: ({ seconds, duration }) => {
			const period = Math.min(3, Math.max(2.8, duration));
			const progress = seekSeconds({ seconds }) / period;
			const now = { time: progress * 90 };
			const lightTime = {
				time: now.time > 15 ? ((now.time - 15) % 62) + 15 : now.time,
			};
			const bounds = silhouetteBounds({ ...readMask(), margin: 0 });
			const cx = bounds ? bounds.x + bounds.width / 2 : 0.5;
			const cy = bounds ? bounds.y + bounds.height / 2 : 0.5;
			// Blur, transform and glow receive their first controller update one frame after the fluid.
			const first = seconds < 0.5 / frameRate;
			const prev = {
				time:
					(seekSeconds({ seconds: Math.max(0, seconds - 1 / frameRate) }) /
						period) *
					90,
			};
			return {
				noise: [
					progress * 2.9 * (speed === undefined ? 1 : 0.5 + 1.5 * speed),
					radius(now) / 98,
				],
				lamp: [
					cx - 0.5 + lightX(lightTime) / 900,
					cy - 0.5 + (1 - lightY(lightTime) / 1920) * 1.2,
					lightHeight(now) * 0.006,
				],
				blend: [
					cx,
					cy,
					100 / black(now),
					10000 / (whiteA(now) * whiteB(now)),
					100 / scale(now),
					opacity(now) / 100,
				],
				blur: first ? 21 : Math.floor(blur(prev) / 2),
				transform: first
					? [0, 0, -0.747705936, 1]
					: [
							Math.fround(x(prev)) / 1080 - 0.5,
							0.5 - Math.fround(y(prev)) / 1920,
							angle(prev),
							zoom(prev) / 100,
						],
				threshold: first ? 0.997187793 : threshold(prev) * 0.007,
				power: first ? 0.0737628937 : power(prev) * 1.3,
			};
		},
	});
}
