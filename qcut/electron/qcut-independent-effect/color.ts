export type ColorKind =
	| "chromatic-offset"
	| "negative-orange"
	| "negative-color"
	| "negative-blue"
	| "negative-purple";

export interface ColorOptions {
	kind: ColorKind;
	input: Uint8Array;
	width: number;
	height: number;
	seconds?: number;
	value?: number;
	secondValue?: number;
	ramp?: Uint8Array;
}

function offsetChannel({
	input,
	output,
	width,
	height,
	channel,
	dx,
	dy,
}: {
	input: Uint8Array;
	output: Uint8ClampedArray;
	width: number;
	height: number;
	channel: number;
	dx: number;
	dy: number;
}) {
	const ix = Math.floor(dx);
	const iy = Math.floor(dy);
	const fx = Math.round((dx - ix) * 256) / 256;
	const fy = Math.round((dy - iy) * 256) / 256;
	const maxCol = width - 1;
	const maxRow = height - 1;
	for (let row = 0; row < height; row++) {
		const y = row + iy;
		const top = Math.max(0, Math.min(maxRow, y)) * width * 4;
		const bottom = Math.max(0, Math.min(maxRow, y + 1)) * width * 4;
		let dest = row * width * 4 + channel;
		for (let col = 0; col < width; col++) {
			const x = col + ix;
			const a = Math.max(0, Math.min(maxCol, x)) * 4 + channel;
			const b = Math.max(0, Math.min(maxCol, x + 1)) * 4 + channel;
			const left = input[top + a] * (1 - fy) + input[bottom + a] * fy;
			const right = input[top + b] * (1 - fy) + input[bottom + b] * fy;
			output[dest] = left + fx * (right - left);
			dest += 4;
		}
	}
}

function negative({
	input,
	output,
	ramp,
	speed,
	amount,
	seconds,
}: {
	input: Uint8Array;
	output: Uint8ClampedArray;
	ramp: Uint8Array;
	speed: number;
	amount: number;
	seconds: number;
}) {
	if (!amount) return;
	const f = Math.fround;
	// Phase wraps at the gradient seam, where even a microsecond changes the color.
	const clock = f(Math.round(seconds * 1e6) / 1e6);
	const cycles = f(f(clock * 13 * (0.5 + 1.5 * f(speed))) / 10);
	const phase = cycles - Math.floor(cycles);
	for (let i = 0; i < input.length; i += 4) {
		const red = f(input[i] / 255) * f(0.3);
		const green = f(input[i + 1] / 255) * f(0.59);
		const blue = f(input[i + 2] / 255) * f(0.11);
		const gray = f(red + f(green + blue));
		const level = f(gray + phase);
		const t = Math.max(
			0,
			Math.min(1023, (level - Math.floor(level)) * 1024 - 0.5)
		);
		const a = Math.floor(t);
		const b = Math.min(a + 1, 1023);
		const weight = Math.round((t - a) * 256) / 256;
		for (let c = 0; c < 3; c++) {
			const left = ramp[4 * a + c];
			const color = left + weight * (ramp[4 * b + c] - left);
			const old = input[i + c];
			output[i + c] = old + amount * (color - old);
		}
	}
}

export function renderColorEffect({
	kind,
	input,
	width,
	height,
	seconds = 0,
	value,
	secondValue,
	ramp,
}: ColorOptions): Uint8Array {
	if (
		!Number.isSafeInteger(width) ||
		!Number.isSafeInteger(height) ||
		width < 1 ||
		height < 1 ||
		input.length !== 4 * width * height
	) {
		throw new RangeError("Expected an RGBA frame of the specified size.");
	}
	if (
		!Number.isFinite(seconds) ||
		seconds < 0 ||
		[value, secondValue].some(
			(number) =>
				number !== undefined &&
				(!Number.isFinite(number) || number < 0 || number > 1)
		)
	) {
		throw new RangeError("Invalid color effect time or adjustment.");
	}
	const output = new Uint8ClampedArray(input);
	if (kind === "chromatic-offset") {
		// Offsets on both axes use frame width, with positive Y pointing upward.
		const dx = ((value ?? 0.6) - 0.5) * 0.04 * width;
		const dy = (0.5 - (secondValue ?? 0.5)) * 0.04 * width;
		if (dx || dy) {
			const frame = { input, output, width, height };
			offsetChannel({ ...frame, channel: 0, dx, dy });
			offsetChannel({ ...frame, channel: 2, dx: -dx, dy: -dy });
		}
	} else {
		if (ramp?.length !== 4096)
			throw new Error("A verified 1024-pixel color ramp is required.");
		negative({
			input,
			output,
			ramp,
			speed: value ?? 0.33,
			amount: secondValue ?? 1,
			seconds,
		});
	}
	return new Uint8Array(output.buffer);
}
