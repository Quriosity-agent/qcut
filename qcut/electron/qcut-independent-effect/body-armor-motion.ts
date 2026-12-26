import type { BodyPose } from "./effect-pose.js";
import type { Mount } from "./body-mount-motion.js";
import { bodyControls } from "./body-controls.js";
import { shoulderRig } from "./body-shoulders.js";
import { sequenceFrameIndex } from "./sequence.js";

export type Armor = Extract<Mount, { layout: "arrows" }>;

export function armorMotion({
	profile,
	aspect,
	values,
}: {
	profile: Armor;
	aspect: number;
	values: readonly (number | undefined)[];
}) {
	const { at } = bodyControls({ profile, values });
	const tracks = profile.streams.map(({ fps, strips }) => ({
		fps,
		frames: strips[0].frames,
		hold: true,
		end: strips[0].frames / fps,
	}));
	const [shield, title, back, arrow] = tracks;
	const a = 0.5 + arrow.end - 0.7;
	const b = a + shield.end - 0.8;
	const c = b + title.end - 0.5;
	const starts = [a, b, c, 0];
	const period = c + back.end + 2;
	const shoulders = shoulderRig({ aspect, reference: 0.21779212355614 });
	let time = 0;
	const visible = ({ index }: { index: number }) =>
		time > starts[index] && time < starts[index] + tracks[index].end;
	return {
		visible,
		transform({ index }: { index: number }) {
			if (index === 2) return [0, 0, Number(visible({ index })), 1];
			if (index === 1)
				return [
					(0.053125 * aspect + 1) / 2,
					(1 - 0.00234375) / 2,
					visible({ index }) ? 0.7 * aspect : 0,
					1.244,
				];
			const left = index === 3;
			return shoulders.transform({
				left,
				visible: visible({ index: 3 }) && (left || time > 0.5),
			});
		},
		indices: () =>
			tracks.map((p, index) =>
				sequenceFrameIndex({
					seconds: 0,
					startOffset: Math.max(time - starts[index], 0),
					profile: p,
				})
			),
		update({ seconds, pose }: { seconds: number; pose: BodyPose | null }) {
			time = at({ seconds }) % period;
			shoulders.update({ pose, active: visible({ index: 3 }) });
		},
	};
}
