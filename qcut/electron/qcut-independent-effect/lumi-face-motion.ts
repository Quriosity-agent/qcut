import { seekSeconds } from "./effect-clock.js";
import { faceSequenceTime } from "./lumi-face-keyframes.js";
import type { LumiFaceProfile } from "./lumi-face-profile.js";
interface Clock {
	profile: LumiFaceProfile;
	seconds: number;
	speed?: number;
}
export function faceCompositionTime({ profile, seconds, speed }: Clock) {
	if (
		!Number.isFinite(seconds) ||
		seconds < 0 ||
		(speed !== undefined && (!Number.isFinite(speed) || speed < 0 || speed > 1))
	)
		throw new RangeError("Invalid face sprite clock.");
	const rate =
		profile.slider === "effects_adjust_speed"
			? (speed ?? profile.defaultValue)
			: undefined;
	const [min, max] = profile.speedRange ?? [0.5, 2];
	const multiplier = rate === undefined ? 1 : min + (max - min) * rate;
	let timestamp = seconds;
	if (profile.clip) timestamp = Math.round(seconds * 1e6) / 1e6;
	else if (profile.sequenceClock) timestamp = seekSeconds({ seconds });
	const time = timestamp * multiplier;
	if (!Number.isSafeInteger(Math.floor(time * 1000)))
		throw new RangeError("Face animation time out of range.");
	return profile.loopSeconds ? time % profile.loopSeconds : time;
}
interface VideoPosition {
	seconds: number;
	target: number;
	primed: boolean;
}
export function createFaceClock() {
	let previous: VideoPosition | undefined;
	return (clock: Clock & { captured?: boolean }) => {
		if (previous && clock.seconds < previous.seconds) previous = undefined;
		// A hidden clip cannot prime the video decoder until a face has been acquired.
		if (
			clock.captured === false &&
			(!previous || clock.profile.clip?.fps === 25)
		)
			return faceSpriteIndices(clock);
		const result = faceFrames({ ...clock, previous });
		previous = result.position;
		return result.indices;
	};
}

export function faceSpriteIndices(clock: Clock) {
	return faceFrames(clock).indices;
}
function primesSeek({ fps, target }: { fps: number; target: number }) {
	const frame = Math.floor(target);
	if (fps !== 25 || frame <= fps) return false;
	// A long initial seek uses the source time base. Reproduce both float
	// roundings before truncating to ticks, including positions just below a PTS.
	const timescale = 25000;
	const ticks = Math.fround(Math.fround(frame / fps) * timescale);
	return Math.trunc(ticks) >= frame * (timescale / fps);
}

function faceFrames({
	profile,
	seconds,
	speed,
	previous,
}: Clock & { previous?: VideoPosition }): {
	indices: number[];
	position?: VideoPosition;
} {
	const elapsed = faceCompositionTime({ profile, seconds, speed });
	if (profile.clip) {
		const { fps, frames } = profile.clip;
		const mapped =
			faceSequenceTime({ seconds: elapsed, extended: false }) * fps + 0.5;
		const target =
			profile.sequenceClock === "repeat"
				? mapped % frames
				: Math.min(mapped, frames - 1);
		// A source wrap clears the decoder delay. At 30 fps a sparse
		// seek past frame zero retains it until the decoder reaches zero.
		const prior =
			previous && seconds >= previous.seconds ? previous : undefined;
		const gap = Math.floor(target) - Math.floor(prior?.target ?? 0);
		const primed =
			gap > fps && fps === 25
				? primesSeek({ fps, target })
				: !!prior &&
					(prior.primed ||
						(target < prior.target && (fps === 25 || target < 1)));
		const index = Math.max(0, Math.floor(target) - Number(!primed));
		return { indices: [index], position: { seconds, target, primed } };
	}
	const indices = profile.streams.map(({ fps, strips }) => {
		const frames = strips[0].frames;
		if (frames === 1) return 0;
		if (profile.sequenceClock) {
			const mapped = faceSequenceTime({
				seconds: elapsed,
				extended: profile.sequenceClock === "extended",
			});
			const index = Math.floor(mapped * fps + 0.5);
			return profile.sequenceClock === "hold"
				? Math.min(index, frames - 1)
				: index % frames;
		}
		const t = Math.fround(elapsed * fps);
		const lower = Math.floor(t);
		// Lumi samples the nearest image with ties to even, unlike Seek's truncated clock.
		const index = t - lower === 0.5 ? lower + (lower % 2) : Math.round(t);
		const length = frames - Number(!!profile.repeatedEndpoint);
		if (!Number.isSafeInteger(index))
			throw new RangeError("Face sprite time out of range.");
		return index % length;
	});
	return { indices };
}
