import { bodyControls } from "./body-controls.js";
import { bodyFrameTime } from "./body-anchor-motion.js";
import { sequenceFrameIndex } from "./sequence.js";
import type { BodyPose } from "./effect-pose.js";
import type { BODY_EMITTERS } from "./body-emitter-presets.js";

export type Emitter = (typeof BODY_EMITTERS)[number];

function measureTorso({ pose }: { pose: BodyPose | null }) {
	if (!pose) return;
	const { points, rect } = pose;
	const neck = points[1],
		left = points[8],
		right = points[11];
	if ([neck, left, right].some((p) => !p.valid || p.score <= 0.4)) return;
	const x = (left.x + right.x) / 2,
		y = (left.y + right.y) / 2;
	const dx = x - neck.x,
		dy = y - neck.y;
	return {
		x: x + neck.x - 1,
		y: y + neck.y - 1,
		scale: (1 + rect.width * rect.height) / 2,
		angle:
			dy === 0 ? (dx > 0 ? Math.PI / 2 : -Math.PI / 2) : -Math.atan(dx / dy),
	};
}

export function emitterMotion({
	profile,
	aspect,
	frameRate,
	values,
}: {
	profile: Emitter;
	aspect: number;
	frameRate: number;
	values: readonly (number | undefined)[];
}) {
	const { layout } = profile;
	const { speed, speedControl, size, shift, hue } = bodyControls({
		profile,
		values,
	});
	const fire = layout === "flame",
		rings = layout === "rings",
		fox = layout === "fox";
	const rate = rings || fox ? 2 * speedControl : 1;
	const stream = profile.streams[0],
		fps = stream.fps,
		frames = stream.strips[0].frames;
	const start = fire ? 0 : fox ? 0.2 : 0.7;
	const scale = fox ? size : size + 0.5;
	const slots = profile.streams.map((_, index) => ({
		index: 0,
		clock: [0, 0, 0, 0],
		start: rings ? 0.32 * (2 - index) : start,
	}));
	// Parent translation lags the current bounds by one tick. A first-tick detection
	// has no calibrated extent to project into the next tick.
	let previous: { x: number; y: number } | undefined = { x: 0, y: 0 };
	let now = 0,
		first = true;
	return {
		indices: () => slots.map((s) => s.index),
		transform: ({ index }: { index: number }) => slots[index].clock,
		mix: () => {
			const age = now - (fire ? 1.7 : 0.875);
			return [
				Number(age >= 0 && age < 0.625),
				(age * 8) % 1,
				(age * 4) % 1,
				hue,
			];
		},
		update({ seconds, pose }: { seconds: number; pose: BodyPose | null }) {
			const frame = bodyFrameTime({ seconds, frameRate });
			now = fire ? frame * speed : frame;
			const torso = measureTorso({ pose });
			const center = previous;
			if (torso) {
				previous = first ? undefined : { x: torso.x, y: torso.y };
			}
			first = false;
			const t = rings ? (now * rate) % 2 : now;
			const angle =
				rings && t >= 0.64 && t < frames / fps && torso ? torso.angle : 0;
			const co = Math.cos(angle),
				si = Math.sin(angle);
			for (const [index, slot] of slots.entries()) {
				const elapsed = (t - slot.start) * (rings ? 1 : rate);
				slot.clock = [0, 0, 0, 0];
				if (t < slot.start || elapsed >= frames / fps) continue;
				slot.index = sequenceFrameIndex({
					seconds: 0,
					startOffset: elapsed,
					profile: { fps, frames, hold: true },
				});
				if (fire) {
					// The flame sprite initializes after color events. Only its composite sees the hue.
					slot.clock = [
						(0.03125 * aspect + 1) / 2,
						(1 + 0.0546875) / 2,
						0.9890625 * aspect,
						0.9890625,
						1,
					];
					continue;
				}
				if (!torso || !center) continue;
				const offset = rings ? 0.1 - index * 0.2 : fox ? size - 0.5 : shift;
				const width = scale * torso.scale * (rings ? 0.5 : 1),
					height = scale * torso.scale * (rings ? 0.2 : 1);
				slot.clock = [
					(1 + center.x - si * offset * torso.scale * aspect) / 2,
					(1 + center.y + co * offset * torso.scale) / 2,
					width * aspect,
					height,
					hue,
					co,
					si,
					aspect,
				];
			}
		},
	};
}
