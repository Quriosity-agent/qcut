export type CurtainKind =
	| "contrast-pulse"
	| "grayscale-in"
	| "color-in"
	| "exposure-down"
	| "white-flash"
	| "black-flash"
	| "disco-flash"
	| "disco-color";

interface CurtainFrame {
	kind: CurtainKind;
	input: Uint8Array;
	output?: Uint8Array;
	width: number;
	height: number;
	value?: number;
	seconds: number;
}

const f = Math.fround;
const channel = Float32Array.from({ length: 256 }, (_, i) => i / 255);
const flash = [0.33, 0.66, 1, 0.66, 0.33, 0];
const lumaRed = channel.map((c) => c * f(0.299));
const lumaGreen = channel.map((c) => c * f(0.587));
const lumaBlue = channel.map((c) => c * f(0.114));

function smooth({ value }: { value: number }) {
	const t = f(Math.max(0, Math.min(value, 1)));
	return f(f(t * t) * f(3 - 2 * t));
}

function tint({ phase, power }: { phase: number; power: number }) {
	const wave = f(Math.sin(f(phase * 100)));
	const strength = f((wave - Math.floor(wave)) ** power);
	return 0.24 * smooth({ value: (strength - 0.3) / 0.4 });
}

function colorFrame({
	input,
	output,
	kind,
	time,
}: {
	input: Uint8Array;
	output: Uint8Array;
	kind: CurtainKind;
	time: number;
}) {
	const monochrome = kind === "grayscale-in";
	const pulse = kind === "contrast-pulse";
	const step = f(8 * f(0.3 * time)) % 2;
	const rise = smooth({ value: f(step * step) });
	const contrast = f(1.5 * (rise > f(0.66) ? 1 - rise : rise));
	const amount = monochrome
		? Math.min(1, time * 0.5)
		: 1 - smooth({ value: time * 0.5 });
	for (let i = 0; i < input.length; i += 4) {
		const y = f(
			f(lumaRed[input[i]] + lumaGreen[input[i + 1]]) + lumaBlue[input[i + 2]]
		);
		const offset = pulse ? (y - 0.5) * contrast : y * amount;
		const gain = pulse ? 1 : 1 - amount;
		for (let c = i; c < i + 3; c++) {
			const value = Math.round(255 * f(channel[input[c]] * gain + offset));
			output[c] = Math.max(0, Math.min(255, value));
		}
		output[i + 3] = input[i + 3];
	}
}

export function renderCurtain({
	kind,
	input,
	output = new Uint8Array(input.length),
	width,
	height,
	value,
	seconds,
}: CurtainFrame): Uint8Array {
	if (
		!Number.isSafeInteger(width) ||
		!Number.isSafeInteger(height) ||
		width < 1 ||
		height < 1 ||
		input.length !== width * height * 4 ||
		output.length !== input.length
	)
		throw new RangeError("Expected matching RGBA frames.");
	if (
		!Number.isFinite(seconds) ||
		seconds < 0 ||
		(value !== undefined && (!Number.isFinite(value) || value < 0 || value > 1))
	)
		throw new RangeError("Invalid effect time or speed.");
	const speed =
		value ??
		(kind === "disco-flash"
			? 1
			: kind === "contrast-pulse" ||
					kind === "white-flash" ||
					kind === "black-flash" ||
					kind === "disco-color"
				? 0.33
				: 1 / 3);
	const clock = f(Math.round(seconds * 1e6) / 1e6);
	const rate = 0.5 + 1.5 * speed;
	const elapsed = clock * rate;
	if (
		kind === "grayscale-in" ||
		kind === "color-in" ||
		kind === "contrast-pulse"
	) {
		colorFrame({ input, output, kind, time: f(elapsed) });
		return output;
	}
	let amount = 0;
	let gain = 1;
	let tints: number[] | undefined;
	switch (kind) {
		case "white-flash":
			amount = f(flash[Math.floor(elapsed * 30) % flash.length]);
			gain = 1 - amount;
			break;
		case "black-flash":
			gain = Math.floor(elapsed / 0.09) % 2 === 0 ? 1 : 0.2;
			break;
		case "exposure-down":
			gain = f(2 ** (-2 * Math.min(1, f(elapsed) / 3)));
			break;
		case "disco-flash":
			amount = f(0.1 * smooth({ value: f(clock * 5 * (1 + speed)) % 1 }));
			break;
		case "disco-color": {
			const phase = f(clock / rate);
			tints = [
				tint({ phase: f(phase * 5), power: 1.4 }),
				tint({ phase: f(phase * 2), power: 1.2 }),
				tint({ phase: f(phase * 9), power: 1.6 }),
			];
			break;
		}
		default:
			throw new Error("Unsupported curtain effect");
	}
	const lut = new Uint8Array(tints ? 768 : 256);
	for (let index = 0; index < lut.length; index++) {
		const tintAmount = tints?.[Math.floor(index / 256)] ?? amount;
		const scale = tints ? 1 - tintAmount : gain;
		lut[index] = Math.min(
			255,
			Math.round(255 * f(channel[index % 256] * scale + tintAmount))
		);
	}
	const green = tints ? 256 : 0;
	const blue = tints ? 512 : 0;
	for (let i = 0; i < input.length; i += 4) {
		output[i] = lut[input[i]];
		output[i + 1] = lut[green + input[i + 1]];
		output[i + 2] = lut[blue + input[i + 2]];
		output[i + 3] = input[i + 3];
	}
	return output;
}
