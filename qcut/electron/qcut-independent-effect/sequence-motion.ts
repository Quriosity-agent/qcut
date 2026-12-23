// These scripts advance by the most recent frame delta as well as local seek time.
export function advancedSequenceTime({
	seconds,
	frameRate,
}: {
	seconds: number;
	frameRate: number;
}) {
	if (!Number.isFinite(frameRate) || frameRate <= 0)
		throw new RangeError("Invalid sequence frame rate.");
	const current = Math.round(seconds * 1e6);
	const previous = Math.max(0, Math.round((seconds - 1 / frameRate) * 1e6));
	return (2 * current - previous) / 1e6;
}

const OFFSETS = [
	[-1, 1],
	[-1, -1],
	[1, -1],
	[1, 1],
	[0, 0],
	[1, 1],
	[1, -1],
	[-1, -1],
	[-1, 1],
	[0, 0],
] as const;

export function shakeSequenceInput({
	input,
	width,
	height,
	seconds,
}: {
	input: Uint8Array;
	width: number;
	height: number;
	seconds: number;
}) {
	if (input.byteLength !== width * height * 4)
		throw new RangeError("Invalid shake frame.");
	const phase =
		Math.floor((Math.round(seconds * 1e6) * 12) / 1e6) % OFFSETS.length;
	const [sx, sy] = OFFSETS[phase];
	if (!sx && !sy) return input;
	const x = sx * width * 0.007;
	const y = sy * height * 0.007;
	const leftOffset = Math.floor(x);
	const topOffset = Math.floor(y);
	const dx = Math.round((x - leftOffset) * 256);
	const dy = Math.round((y - topOffset) * 256);
	const output = new Uint8Array(input.length);
	for (let row = 0; row < height; row++) {
		const top = Math.min(height - 1, Math.max(0, row + topOffset)) * width;
		const bottom =
			Math.min(height - 1, Math.max(0, row + topOffset + 1)) * width;
		for (let col = 0; col < width; col++) {
			const left = Math.min(width - 1, Math.max(0, col + leftOffset));
			const right = Math.min(width - 1, Math.max(0, col + leftOffset + 1));
			for (let c = 0; c < 4; c++) {
				const a =
					input[(top + left) * 4 + c] * (256 - dx) +
					input[(top + right) * 4 + c] * dx;
				const b =
					input[(bottom + left) * 4 + c] * (256 - dx) +
					input[(bottom + right) * 4 + c] * dx;
				output[(row * width + col) * 4 + c] = Math.round(
					(a * (256 - dy) + b * dy) / 65536
				);
			}
		}
	}
	return output;
}
