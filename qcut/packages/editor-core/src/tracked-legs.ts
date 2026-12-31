/** Top-left source coordinates. Horizontal radii are fractions of source width. */
export interface LegPoint {
	x: number;
	y: number;
	radius: number;
}

export interface TrackedLeg {
	hip: LegPoint;
	knee: LegPoint;
	ankle: LegPoint;
	confidence: number;
}

export interface TrackedLegFrame {
	/** Absolute media seconds, independent of timeline position, trims and speed. */
	time: number;
	left?: TrackedLeg;
	right?: TrackedLeg;
}

export interface TrackedLegs {
	slim: number;
	lengthen: number;
	frames: TrackedLegFrame[];
}

function record(value: unknown): value is Record<string, unknown> {
	return !!value && typeof value === "object" && !Array.isArray(value);
}

function validNumber(
	value: unknown,
	min: number,
	max: number
): value is number {
	return (
		typeof value === "number" &&
		Number.isFinite(value) &&
		value >= min &&
		value <= max
	);
}

function readPoint(value: unknown): LegPoint | undefined {
	// An ankle can leave the frame while the thigh is still visible.
	if (
		!record(value) ||
		!validNumber(value.x, -1, 2) ||
		!validNumber(value.y, -1, 2) ||
		!validNumber(value.radius, 0.0001, 0.5)
	)
		return;
	return { x: value.x, y: value.y, radius: value.radius };
}

function readLeg(value: unknown): TrackedLeg | undefined {
	if (!record(value) || !validNumber(value.confidence, 0, 1)) return;
	const hip = readPoint(value.hip);
	const knee = readPoint(value.knee);
	const ankle = readPoint(value.ankle);
	if (!hip || !knee || !ankle || knee.y <= hip.y || ankle.y <= knee.y) return;
	return { hip, knee, ankle, confidence: value.confidence };
}

export function normalizeTrackedLegs({
	trackedLegs,
}: {
	trackedLegs: unknown;
}): TrackedLegs | undefined {
	if (!record(trackedLegs)) return;
	const { slim, lengthen, frames } = trackedLegs;
	if (
		!validNumber(slim, 0, 100) ||
		!validNumber(lengthen, 0, 100) ||
		!Array.isArray(frames) ||
		!frames.length ||
		frames.length > 18000
	)
		return;
	const normalized: TrackedLegFrame[] = [];
	let previous = -1;
	let found = false;
	for (const frame of frames) {
		if (
			!record(frame) ||
			!validNumber(frame.time, 0, Number.MAX_SAFE_INTEGER) ||
			frame.time <= previous
		)
			return;
		const left = readLeg(frame.left);
		const right = readLeg(frame.right);
		if (
			(frame.left !== undefined && !left) ||
			(frame.right !== undefined && !right)
		)
			return;
		found ||= Boolean(left || right);
		normalized.push({
			time: frame.time,
			...(left ? { left } : {}),
			...(right ? { right } : {}),
		});
		previous = frame.time;
	}
	return found ? { slim, lengthen, frames: normalized } : undefined;
}

const MAX_HOLD_SECONDS = 0.1;

function sampleTolerance({ interval }: { interval: number }): number {
	// Allow microsecond timestamp rounding without skipping a neighboring sample.
	return Math.min(0.000001, interval / 2);
}

/** Hold a sample only for its own frame. Never warp through an occlusion or long gap. */
export function trackedLegFrameAt({
	frames,
	time,
}: {
	frames: readonly TrackedLegFrame[];
	time: number;
}): TrackedLegFrame | undefined {
	if (!Number.isFinite(time)) return;
	let lo = 0;
	let hi = frames.length;
	while (lo < hi) {
		const mid = lo + Math.floor((hi - lo) / 2);
		if (frames[mid].time <= time) lo = mid + 1;
		else hi = mid;
	}
	const next = frames[lo];
	if (next) {
		const interval =
			lo > 0 ? next.time - frames[lo - 1].time : MAX_HOLD_SECONDS;
		if (next.time - time <= sampleTolerance({ interval })) lo++;
	}
	const frame = frames[lo - 1];
	if (!frame || !(frame.left || frame.right)) return;
	const interval =
		lo === frames.length && lo > 1
			? Math.min(frame.time - frames[lo - 2].time, MAX_HOLD_SECONDS)
			: MAX_HOLD_SECONDS;
	if (time - frame.time >= interval - sampleTolerance({ interval })) return;
	return frame;
}
