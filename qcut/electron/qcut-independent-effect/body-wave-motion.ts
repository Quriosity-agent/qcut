import { bodyControls, torso } from "./body-controls.js";
import { bodyFrameTime } from "./body-anchor-motion.js";
import { bodyScale } from "./body-pair-motion.js";
import type { BodyPose } from "./effect-pose.js";
import type { BODY_WAVES } from "./body-wave-presets.js";
import { sequenceFrameIndex } from "./sequence.js";

export type Wave = (typeof BODY_WAVES)[number];

export function waveMotion({
	profile,
	frameRate,
	values,
	width,
	height,
}: {
	profile: Wave;
	frameRate: number;
	values: readonly (number | undefined)[];
	width: number;
	height: number;
}) {
	const { hue, speedControl } = bodyControls({ profile, values });
	const dream = profile.layout === "dream";
	const speed = dream ? 1 : 0.5 + 2 * speedControl;
	const [front, back] = profile.streams.map(
		({ fps, strips }) => strips[0].frames / fps
	);
	const frontStart = dream ? 0.1 : back + 0.1;
	const backStart = dream ? frontStart + front - back - 0.2 : 0;
	const waveStart = dream ? 0 : frontStart + front - 0.5625;
	const tracks = profile.streams.map(({ fps, strips }, index) => ({
		fps,
		frames: strips[0].frames,
		hold: true,
		start: index === 0 ? frontStart : backStart,
		end: index === 0 ? frontStart + front : backStart + back,
	}));
	const aspect = width / height;
	const hands = [7, 4].map((joint) => ({ joint, x: 0, y: 0 }));
	const scale = bodyScale();
	let time = 0,
		cx = 0,
		cy = 0,
		armed = false;
	let span = 0.727461338 / 0.357906342;
	const visible = ({ index }: { index: number }) =>
		time >= tracks[index].start && time < tracks[index].end;
	return {
		hue,
		visible,
		update({ seconds, pose }: { seconds: number; pose: BodyPose | null }) {
			time = bodyFrameTime({ seconds, frameRate }) * speed;
			if (!visible({ index: 0 })) armed = false;
			if (!pose) return;
			if (!dream) {
				const center = torso({ pose, hipWeight: 0.3, confidence: -Infinity });
				if (center) {
					cx = 0.5 + center.x * aspect * 0.5;
					cy = 0.5 + center.y * 0.5;
				}
				return;
			}
			const zoom = scale(pose);
			// The wrist burst samples pose and depth once. The ripple continues from those same emitters.
			if (armed || !visible({ index: 0 })) return;
			armed = true;
			span = 0.42 * zoom;
			for (const hand of hands) {
				const pt = pose.points[hand.joint];
				hand.x = pt.score > 0.4 ? 2 * pt.x - 1 : 0;
				hand.y = pt.score > 0.4 ? 2 * pt.y - 1 : 0;
			}
		},
		hand({ index }: { index: number }) {
			const { x, y } = hands[index];
			return [
				0.5 + 0.5 * x,
				0.5 + 0.5 * y,
				visible({ index: 0 }) ? span / aspect : 0,
				span,
			];
		},
		indices: () =>
			tracks.map((p, index) =>
				sequenceFrameIndex({
					seconds: 0,
					profile: p,
					startOffset: visible({ index }) ? time - p.start : 0,
				})
			),
		wave: () => [
			time >= waveStart ? time - waveStart : -1,
			hands[0].x * aspect,
			hands[0].y,
			hands[1].x * aspect,
			hands[1].y,
			dream ? 1 : 0.25,
		],
		background() {
			return [
				Number(visible({ index: 1 })),
				Number(time < 2 * back),
				Math.min(1, time / back) * 0.7 - 0.35,
				Math.max(0, (time - back) / back) * 0.7 - 0.35,
				cx,
				cy,
			];
		},
	};
}
