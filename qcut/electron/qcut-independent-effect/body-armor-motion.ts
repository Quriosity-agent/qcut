import type { BodyPose } from "./effect-pose.js";
import type { Mount } from "./body-mount-motion.js";
import { bodyControls } from "./body-controls.js";
import { bodyDistance, perspective } from "./body-pair-motion.js";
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
	let time = 0,
		zoom = 1,
		armed = false,
		lx = 0.2 * aspect,
		ly = 0.2,
		rx = -0.3 * aspect,
		ry = 0.5;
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
			const x = left ? lx : rx,
				y = left ? ly : ry;
			// Both arrows sample the same atlas time even though the second is gated half a second later.
			const on = visible({ index: 3 }) && (left || time > 0.5);
			const size = zoom * (left ? 0.327 : 0.214);
			return [(1 + x) * 0.5, (1 + y) * 0.5, on ? size * aspect : 0, size];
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
			const distance = pose ? bodyDistance(pose) : 0;
			if (distance > 0)
				zoom = perspective({ distance, reference: 0.21779212355614 });
			if (!visible({ index: 3 })) {
				armed = false;
				return;
			}
			const left = pose?.points[5],
				right = pose?.points[2];
			if (!armed || !pose) {
				lx =
					left && left.score > 0.5
						? 2 * left.x - 1 + 0.1 * aspect
						: 0.2 * aspect;
				ly = left && left.score > 0.5 ? 2 * left.y - 1 - 0.2 : 0.2;
			}
			armed = true;
			rx = right && right.score > 0.5 ? 2 * right.x - 1 : -0.3 * aspect;
			ry = right && right.score > 0.5 ? 2 * right.y - 1 : 0.5;
		},
	};
}
