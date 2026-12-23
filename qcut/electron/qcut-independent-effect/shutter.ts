export type ShutterKind =
	| "horizontal-open"
	| "vertical-open"
	| "horizontal-close"
	| "vertical-close";

interface ShutterFrame {
	kind: ShutterKind;
	input: Uint8Array;
	output?: Uint8Array;
	width: number;
	height: number;
	seconds: number;
	duration: number;
}

const GRID = 300;
const RESOLUTION = 1024;
const STEP = RESOLUTION / GRID;

// Integrate a partially covered source texel before resampling the aperture.
function area({ edge, at }: { edge: number; at: number }) {
	const first = Math.floor(edge);
	const size = Math.max(at - first, 0);
	return Math.max(0, size - 1) + Math.min(1, size) * (1 - edge + first);
}

function transmission({ phase, length }: { phase: number; length: number }) {
	const result = new Float32Array(length);
	if (phase < 2) return result;
	if (phase >= 120) return result.fill(1);
	// The two sides travel at different speeds and cross slightly off-center.
	const left = (150.6787233 - 1.2654131 * phase) * STEP;
	const right = (148.139432 + 1.27527065 * phase) * STEP;
	const mask = new Uint8Array(GRID);
	let previous = 0;
	for (let i = 0; i < GRID; i++) {
		const at = (i + 1) * STEP;
		const current = area({ edge: left, at }) - area({ edge: right, at });
		mask[i] = Math.max(
			0,
			Math.min(255, Math.round(((current - previous) * 255) / STEP))
		);
		previous = current;
	}
	for (let i = 0; i < length; i++) {
		const pixel = Math.max(
			0,
			Math.min(GRID - 1, ((i + 0.5) * GRID) / length - 0.5)
		);
		const lo = Math.floor(pixel);
		const weight = Math.round((pixel - lo) * 256);
		const coverage =
			mask[lo] * (256 - weight) + mask[Math.min(GRID - 1, lo + 1)] * weight;
		result[i] = Math.round(coverage / 16) / 4080;
	}
	return result;
}

export function renderShutter({
	kind,
	input,
	output = new Uint8Array(input.length),
	width,
	height,
	seconds,
	duration,
}: ShutterFrame): Uint8Array {
	if (
		!Number.isSafeInteger(width) ||
		!Number.isSafeInteger(height) ||
		width < 1 ||
		height < 1 ||
		input.length !== width * height * 4 ||
		output.length !== input.length
	)
		throw new RangeError("Expected matching RGBA frames.");
	if (!Number.isFinite(seconds) || !Number.isFinite(duration) || duration <= 0)
		throw new RangeError("Invalid shutter timing.");
	if (seconds < 0 || seconds >= duration) {
		output.set(input);
		return output;
	}
	if (
		kind !== "horizontal-open" &&
		kind !== "horizontal-close" &&
		kind !== "vertical-open" &&
		kind !== "vertical-close"
	)
		throw new RangeError("Unsupported shutter effect");
	const horizontal = kind === "horizontal-open" || kind === "horizontal-close";
	const closing = kind === "horizontal-close" || kind === "vertical-close";
	// The sequence's local duration is stored in float32. At exact frame
	// boundaries rounding it too late moves the aperture by a full phase.
	const sequenceDuration = 121 / (kind === "vertical-open" ? 30 : 25);
	const progress =
		Math.round(seconds * 1e6) / Math.max(3000000, Math.round(duration * 1e6));
	const phase = Math.min(
		120,
		Math.floor(
			progress * 121 * (sequenceDuration / Math.fround(sequenceDuration)) + 1e-6
		)
	);
	const gains = transmission({
		phase: closing ? 120 - phase : phase,
		length: horizontal ? height : width,
	});
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const i = (y * width + x) * 4;
			const gain = gains[horizontal ? y : x];
			output[i] = Math.round(input[i] * gain);
			output[i + 1] = Math.round(input[i + 1] * gain);
			output[i + 2] = Math.round(input[i + 2] * gain);
			output[i + 3] = input[i + 3];
		}
	}
	return output;
}
