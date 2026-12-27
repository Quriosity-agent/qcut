interface ClipTime {
	lap: number;
	offset: number;
}
export function primedClipFrame({
	frameRate,
	period,
	seconds,
	position,
}: {
	frameRate: number;
	period: number;
	seconds: number;
	position: ({ time }: { time: number }) => ClipTime;
}) {
	if (
		!Number.isFinite(frameRate) ||
		frameRate <= 0 ||
		!Number.isFinite(seconds) ||
		seconds < 0 ||
		!(period > 0)
	)
		throw new RangeError("Invalid video texture clock.");
	const { lap, offset } = position({ time: seconds });
	if (offset === 0) return 0;
	if (lap === 0) return offset - 1;
	// The decoder consumes one sample unless this lap first presented its zero key.
	// Derive that presentation from the output grid so direct seeks agree with playback.
	const boundary = Math.floor(lap * period * frameRate);
	const before = position({ time: boundary / frameRate });
	const first =
		before.lap >= lap ? before : position({ time: (boundary + 1) / frameRate });
	return offset - Number(first.offset !== 0);
}
