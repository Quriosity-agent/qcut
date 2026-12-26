export interface PortraitPassOptions {
	width: number;
	height: number;
	frameRate: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
}

function hostTimestamp({ seconds }: { seconds: number }) {
	return (Math.round(seconds * 1e6) + 200_000) / 1e6;
}

// The host advances in microseconds from a 200 ms preroll. The subtraction
// happens in seconds and determines which side of an exact loop boundary wins.
export function portraitSeconds({ seconds }: { seconds: number }) {
	return hostTimestamp({ seconds }) - 0.2;
}

// Some materials draw before their controller runs. The previous update predicted
// this frame from two separately rounded host timestamps, before removing preroll.
export function predictedPortraitSeconds({
	frame,
	frameRate,
}: {
	frame: number;
	frameRate: number;
}) {
	if (frame < 2) return 0;
	const previous = hostTimestamp({ seconds: (frame - 1) / frameRate });
	const earlier = hostTimestamp({ seconds: (frame - 2) / frameRate });
	return 2 * previous - earlier - 0.2;
}
export { screenParams } from "./seek-edge-pass.js";
export function portraitProgress({
	seconds,
	duration,
}: {
	seconds: number;
	duration: number;
}) {
	return portraitSeconds({ seconds }) / Math.max(2.8, duration);
}
