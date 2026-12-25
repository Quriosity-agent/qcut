import type { LumiFaceProfile } from "./lumi-face-profile.js";
export function faceSpriteIndices({
	profile,
	seconds,
	speed,
}: {
	profile: LumiFaceProfile;
	seconds: number;
	speed?: number;
}) {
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
	return profile.streams.map(({ fps, strips }) => {
		const frames = strips[0].frames;
		if (frames === 1) return 0;
		const t = Math.fround(seconds * multiplier * fps);
		const lower = Math.floor(t);
		// Lumi samples the nearest image with ties to even, unlike Seek's truncated clock.
		const index = t - lower === 0.5 ? lower + (lower % 2) : Math.round(t);
		const length = frames - Number(!!profile.repeatedEndpoint);
		if (!Number.isSafeInteger(index))
			throw new RangeError("Face sprite time out of range.");
		return index % length;
	});
}
