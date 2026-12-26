import { bodyControls, torso } from "./body-controls.js";
import { sequenceFrameIndex } from "./sequence.js";
import type { BodyPose } from "./effect-pose.js";
import type { BODY_TECH } from "./body-tech-presets.js";

export type TechProfile = (typeof BODY_TECH)[number];

const titleDuration = 50 / 24;
const chargeDuration = 31 / 24;
const ringStart = chargeDuration - 0.3;
const ringEnd = ringStart + 29 / 24;
const pulseRate = Math.fround(0.8333);
const waveStart = 43 / (30 * pulseRate);

export function techMotion({
	profile,
	values,
	aspect,
}: {
	profile: TechProfile;
	values: readonly (number | undefined)[];
	aspect: number;
}) {
	const { layout } = profile;
	const pulse = layout === "pulse";
	const ring = layout === "ring";
	const { at, speed, size, shift, hue } = bodyControls({ profile, values });
	const scale = size * (ring ? 0.8 : 0.7);
	// The title-only clock loops immediately. Glitch scenes preserve a one-second gap.
	const end = ring ? ringEnd : titleDuration;
	const period = end + (pulse ? 0 : 1);
	const glitchStart = ring ? chargeDuration : 0.2;
	const glitchEnd = glitchStart + (ring ? 0.3 : 0.4);
	let x = 0,
		y = ring ? -0.003125 : 0,
		time = 0,
		armed = false,
		follow = false;
	const streams = profile.streams.map(({ fps, strips }, i) => ({
		fps,
		frames: strips[0].frames,
		rate: pulse ? pulseRate : 1,
		start: ring && i === 1 ? ringStart : 0,
		visible: false,
		index: 0,
	}));
	function position({ pose }: { pose: BodyPose | null }) {
		const visible = time > (ring ? ringStart : 0) && time < end;
		if (pose && visible) {
			const center = torso({ pose });
			if (!armed) {
				follow = !!center;
				if (center) {
					x = center.x;
					y = center.y + shift;
				}
			}
			if (!follow) {
				x = 0;
				y = shift;
			} else if (center) {
				x = center.x;
				if (layout === "cyber") y = shift;
			}
		}
		armed = visible;
	}
	const glitch = () => !pulse && time > glitchStart && time < glitchEnd;
	return {
		glitch,
		glitchTime: () => [time * 2],
		mix: () => [
			(time - waveStart) * speed,
			Number(pulse && time > waveStart),
			Number(glitch()),
		],
		indices: () => streams.map(({ index }) => index),
		transform: ({ index }: { index: number }) => [
			(1 + x) / 2,
			(1 + y) / 2,
			streams[index].visible ? scale * aspect : 0,
			scale,
			hue,
		],
		update({ seconds, pose }: { seconds: number; pose: BodyPose | null }) {
			time = at({ seconds }) % period;
			for (const stream of streams) {
				const { fps, rate, start, frames } = stream;
				const elapsed = time - start;
				stream.visible = elapsed > 0 && elapsed < frames / (fps * rate);
				if (!stream.visible) continue;
				// Only the incoming timestamp is in microseconds. Rounding the local seek again can drop a frame.
				stream.index = sequenceFrameIndex({
					seconds: 0,
					startOffset: elapsed * rate,
					profile: { frames, fps, hold: true },
				});
			}
			position({ pose });
		},
	};
}
