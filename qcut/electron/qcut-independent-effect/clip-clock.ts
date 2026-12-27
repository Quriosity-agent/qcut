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

// The video reader derives its sampling rate from the entire container.
// An audio tail can shift the result even on a constant-rate video track.
export function containerFrame({
	seconds,
	frames,
	durationMs,
}: {
	seconds: number;
	frames: number;
	durationMs: number;
}) {
	if (
		!Number.isFinite(seconds) ||
		seconds < 0 ||
		!Number.isSafeInteger(frames) ||
		frames < 1 ||
		!Number.isSafeInteger(durationMs) ||
		durationMs < 1
	)
		throw new RangeError("Invalid video container time.");
	const fps = (frames * 1000) / durationMs;
	return Math.min(
		frames - 1,
		Math.floor(Math.fround(seconds + 0.5 / fps) * fps)
	);
}
