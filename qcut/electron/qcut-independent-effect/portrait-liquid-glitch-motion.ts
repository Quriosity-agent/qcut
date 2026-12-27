import { readAnimationLiteral, table } from "./animation-literal.js";
import { cameraClock } from "./camera-flash-motion.js";
import { seekSeconds } from "./effect-clock.js";
import { layerChannels } from "./layer-animation.js";
import { orbitLens } from "./layer-orbit.js";
import { silhouetteBounds } from "./portrait-bounds.js";
import type { ShadowOptions } from "./portrait-shadow-motion.js";

export interface LiquidGlitchSettings extends ShadowOptions {
	frameRate: number;
}
export const liquidLensAngle = 22.9;

export function liquidGlitchPeriod({ speed = 0.308 }: { speed?: number }) {
	if (!(speed >= 0 && speed <= 1))
		throw new RangeError("Invalid liquid glitch speed.");
	return speed < 0.33
		? 3 * (2 - speed / 0.33)
		: 3 * (1 - (0.5 * (speed - 0.33)) / 0.67);
}

export function liquidGlitchMotion({
	width,
	height,
	script,
	readMask,
	frameRate,
	values,
}: LiquidGlitchSettings) {
	if (
		!(frameRate > 0 && Number.isFinite(frameRate)) ||
		values.some((v) => v !== undefined && !(v >= 0 && v <= 1))
	)
		throw new RangeError("Invalid liquid glitch controls.");
	const [speed, distortion = 1, split = 1, light = 1] = values;
	const period = liquidGlitchPeriod({ speed });
	const { depth } = orbitLens({ width, height, fovX: liquidLensAngle });
	const text = script.toString("utf8");
	const channels = ({ index }: { index: number }) =>
		layerChannels({
			tracks: table(
				readAnimationLiteral({ text, name: "ae_attribute" + index })
			),
			subdivisions: 10,
		});
	const result = channels({ index: 1 });
	const subject = channels({ index: 2 });
	const liquid = channels({ index: 3 });
	const exposure = "ADBE_IE_5a1ff1b7caffac514aaba44_0001_0_";
	const radial = "ADBE_IE_a5be906a74ef7c9be2a4ec6_000";
	const warp = "ADBE_IE_92959d1fb849aa97f8ff858_000";
	const grade = "ADBE_IE_ccbd66aa580459426c9d301_000";
	const flash = result({ name: exposure + "0" });
	const matteLight = result({ name: exposure + "1" });
	const shiftX = result({ name: "ADBE_Position_1_1" });
	const shiftY = result({ name: "ADBE_Position_1_1", axis: 1 });
	const opacity = result({ name: "ADBE_Opacity_0_0" });
	const radialX = subject({ name: radial + "2_1_1" });
	const radialY = subject({ name: radial + "3_1_2" });
	const amount = subject({ name: radial + "4_1_3" });
	const anchorX = subject({ name: "ADBE_Position_0_0" });
	const anchorY = subject({ name: "ADBE_Position_0_0", axis: 1 });
	const x = subject({ name: "ADBE_Position_0_1_5" });
	const y = subject({ name: "ADBE_Position_1_1_6" });
	const z = subject({ name: "ADBE_Position_2_1_7" });
	const scale = subject({ name: "ADBE_Scale_1_8" });
	const pitch = subject({ name: "ADBE_Rotate_X_1_9" });
	const yaw = subject({ name: "ADBE_Rotate_Y_1_10" });
	const roll = subject({ name: "ADBE_Rotate_Z_1_11" });
	const offset = liquid({ name: "ADBE_Displacement_Map_0005_0_1" });
	const radius = liquid({ name: "CC_Lens_0002_0_2" });
	const contrast = liquid({ name: warp + "1_0_3" });
	const grain = liquid({ name: warp + "2_0_4" });
	const brightness = liquid({ name: grade + "2_0_5" });
	const saturation = liquid({ name: grade + "8_0_6" });
	const separation = liquid({
		name: "Mettle_SkyBox_Chromatic_Aberrat_0004_0_7",
	});
	const power = liquid({ name: "ADBE_IE_4b0df5c7b7f7374f12ba496_0003_0_9" });
	const shine = liquid({ name: exposure + "10" });
	const blur = liquid({ name: radial + "4_0_11" });
	const phase = ({ seconds }: { seconds: number }) =>
		(seekSeconds({ seconds }) % period) / (period + 0.00001);
	return cameraClock({
		evaluate: ({ seconds }) => {
			const progress = phase({ seconds });
			const now = { time: progress * 75 };
			const box = silhouetteBounds({ ...readMask(), margin: 0 });
			const cx = box ? box.x + box.width / 2 : 0.5;
			const cy = box ? box.y + box.height / 2 : 0.5;
			const r = radius(now);
			// The transformed matte uses the complete preceding update, including the previous seek.
			const first = seconds < 0.5 / frameRate;
			const prev = {
				time: phase({ seconds: Math.max(0, seconds - 1 / frameRate) }) * 75,
			};
			const px = first
				? -186.808
				: (x(prev) - 50) * 2.05 + Math.fround(anchorX(prev));
			const py = first
				? 644.468
				: (y(prev) - 50) * 2.05 + Math.fround(anchorY(prev));
			const pz = first ? 3222 : z(prev);
			const factor = depth / (depth + pz / 960);
			return {
				radial: first
					? [60.671, 0.5, 0.5]
					: [amount(prev), radialX(prev) / 100, radialY(prev) / 100],
				view: {
					dx: (px / 540 - 1) * factor,
					dy: (1 - py / 960) * factor,
					scale: (first ? 0.999 : scale(prev) * 0.0205) * factor,
					scaleY: factor,
					pitch: first ? 81.3 : pitch(prev),
					yaw: first ? 34 : yaw(prev),
					roll: first ? -54 : roll(prev),
				},
				offset: offset(now) / 1920,
				lens: [cx, cy, r, Math.max(0, Math.min(100, (0.6 - progress) * 500))],
				warp: [
					r > 0 ? 50 / r : 0,
					grain(now),
					(1 + contrast(now) / 100) * distortion - 1,
				],
				grade: [brightness(now) / 100, saturation(now) / 100] as const,
				separation: separation(now) * 0.0013 * split,
				glow: power(now) * light * 1.3,
				blur: [2 * blur(now), shine(now) * light * 1.3],
				mix: [
					Math.fround(shiftX(now)) / 1080 - 0.5,
					Math.fround(shiftY(now)) / 1920 - 0.5,
					opacity(now) / 100,
					matteLight(now),
					now.time < 10 ? 0 : flash(now),
				],
			};
		},
	});
}
