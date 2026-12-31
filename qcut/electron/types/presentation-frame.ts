/** Zero-based frame containing a timestamp, tolerating division roundoff at a frame boundary. */
export function presentationFrame({
	seconds,
	fps,
	duration,
}: {
	seconds: number;
	fps: number;
	duration?: number;
}): number {
	const frame = Math.max(0, Math.floor(seconds * fps + 1e-8));
	if (duration === undefined) return frame;
	const last = Math.max(0, Math.ceil(duration * fps - 1e-8) - 1);
	return Math.min(frame, last);
}
