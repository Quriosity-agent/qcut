import { bodyControls, torso } from "./body-controls.js";
import { sequenceFrameIndex } from "./sequence.js";
import { bodyFrameTime } from "./body-anchor-motion.js";
import type { BodyPose } from "./effect-pose.js";
import type { BODY_SCENES } from "./body-scene-presets.js";

export type BodyScene = (typeof BODY_SCENES)[number];

export function bodySceneMotion({
	profile,
	values,
	aspect,
	frameRate,
}: {
	profile: BodyScene;
	values: readonly (number | undefined)[];
	aspect: number;
	frameRate: number;
}) {
	const { layout, scale, period } = profile;
	const { speed, size, shift, hue } = bodyControls({ profile, values });
	const panel = layout === "panel";
	const factor = panel ? 2 * size - 1 : size;
	const [
		{
			fps,
			strips: [{ frames }],
		},
	] = profile.streams;
	const rate = Math.fround(profile.rate);
	const end = frames / (fps * rate);
	let x = panel ? 0.0515625 * aspect : 0,
		y = panel ? 0.00859375 : 0,
		index = 0,
		visible = false,
		armed = false,
		time = 0;

	function place({ pose, active }: { pose: BodyPose | null; active: boolean }) {
		const center = pose && torso({ pose });
		if (panel) {
			// The panel updates on every valid detection. Its controller applies vertical shift twice.
			if (active && pose) {
				x = center?.x ?? 0;
				y = center ? center.y + 2 * shift : shift;
			}
		} else {
			// The first visible frame sets the anchor. Only the lightning keeps following X.
			x = 0;
			y = shift;
			if (active && center && (!armed || layout === "spark")) {
				x = center.x;
				if (!armed) y = center.y;
			}
		}
		armed = active;
	}
	return {
		indices: () => [index],
		transform: () => [
			(1 + x) / 2,
			(1 + y) / 2,
			visible ? scale[0] * factor * aspect : 0,
			scale[1] * factor,
			hue,
		],
		mix: () => {
			const timer = 13.1958 + time;
			return [timer, Number(timer > 13.3958 && timer < 14.5958)];
		},
		update({ seconds, pose }: { seconds: number; pose: BodyPose | null }) {
			time = (bodyFrameTime({ seconds, frameRate }) * speed) % period;
			visible = time > 0 && time < end;
			if (visible)
				index = sequenceFrameIndex({
					seconds: 0,
					startOffset: time * rate,
					profile: { frames, fps, hold: true },
				});
			place({ pose, active: time > 0 && (!panel || time < end + 0.5) });
		},
	};
}
