export function extractionClock({ fps }: { fps: number }) {
	let previous: number | undefined;
	let span: number | undefined;
	return ({ seconds, duration }: { seconds: number; duration: number }) => {
		const time = Math.round(seconds * 1e6) / 1e6;
		if (
			previous !== undefined &&
			span === duration &&
			time !== previous &&
			Math.abs(time - previous) <= 1 / fps
		)
			return false;
		previous = time;
		span = duration;
		return true;
	};
}
