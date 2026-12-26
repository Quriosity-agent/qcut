export interface PortraitPassOptions {
	width: number;
	height: number;
	frameRate: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
}

// The host advances in microseconds from a 200 ms preroll. The subtraction
// happens in seconds and determines which side of an exact loop boundary wins.
export function portraitSeconds({ seconds }: { seconds: number }) {
	return (Math.round(seconds * 1e6) + 200_000) / 1e6 - 0.2;
}
export function screenParams({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	return [width, height, 1 + 1 / width, 1 + 1 / height];
}
