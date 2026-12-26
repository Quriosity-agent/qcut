import { effectControls } from "./profiles.js";
import type { BodyPose } from "./effect-pose.js";

export function torso({
	pose,
	confidence = 0.8,
	hipWeight = 0.5,
}: {
	pose: BodyPose;
	confidence?: number;
	hipWeight?: number;
}) {
	const { points: p } = pose;
	if (Math.min(p[1].score, p[8].score, p[11].score) <= confidence) return;
	const neckWeight = 2 * (1 - hipWeight);
	return {
		x: p[1].x * neckWeight + (p[8].x + p[11].x) * hipWeight - 1,
		y: p[1].y * neckWeight + (p[8].y + p[11].y) * hipWeight - 1,
	};
}

export function bodyControls({
	profile,
	values,
}: Parameters<typeof effectControls>[0] & {
	values: readonly (number | undefined)[];
}) {
	const controls = effectControls({ profile });
	const settings = new Map(
		controls.map(({ key, defaultValue }, i) => [key, values[i] ?? defaultValue])
	);
	const speedControl = settings.get("effects_adjust_speed") ?? 1 / 3;
	const speed = 0.5 + 1.5 * speedControl;

	const size = 0.5 + (settings.get("effects_adjust_size") ?? 0.5);
	const shift = (settings.get("effects_adjust_vertical_shift") ?? 0.5) - 0.5;
	const hue = settings.get("effects_adjust_color") ?? 1;
	return {
		speed,
		speedControl,
		size,
		shift,
		hue,
		at: ({ seconds }: { seconds: number }) =>
			(Math.round(seconds * 1e6) / 1e6) * speed,
	};
}
