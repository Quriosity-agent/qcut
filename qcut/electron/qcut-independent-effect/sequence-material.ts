import { createCanvas, loadImage } from "@napi-rs/canvas";
import { sampler } from "./channel-texture.js";
import { readEffectAsset } from "./texture-asset.js";
import { createSequenceBlend } from "./sequence.js";
import type { SequencePreset } from "./sequence-presets.js";

export interface SequenceImage {
	segments: string[];
	size: number;
	sha256: string;
}

// The native sampler uses encoded texels. Skia otherwise corrects palette colors with gAMA.
export function textureBytes({ png }: { png: Buffer }) {
	let offset = 8;
	while (offset + 12 <= png.length) {
		const length = png.readUInt32BE(offset) + 12;
		const chunk = png.toString("ascii", offset + 4, offset + 8);
		if (chunk === "IDAT") break;
		if (chunk === "gAMA")
			return Buffer.concat([
				png.subarray(0, offset),
				png.subarray(offset + length),
			]);
		offset += length;
	}
	return png;
}

async function imagePixels({
	profile,
	image,
	width,
	height,
	signal,
}: {
	profile: SequencePreset;
	image: SequenceImage;
	width: number;
	height: number;
	signal: AbortSignal;
}) {
	const png = await readEffectAsset({ ...profile, ...image, signal });
	if (!png) throw new Error("Invalid sequence material.");
	const source = await loadImage(textureBytes({ png }));
	signal.throwIfAborted();
	if (source.width !== width || source.height !== height)
		throw new Error("Unexpected sequence material dimensions.");
	const canvas = createCanvas(width, height);
	canvas.getContext("2d").drawImage(source, 0, 0);
	// Canvas backing memory can be recycled before the next frame.
	return new Uint8Array(canvas.data());
}

export function createSequenceLut({
	lut,
	strength = 1,
}: {
	lut: Uint8Array;
	strength?: number;
}) {
	if (
		lut.length !== 512 * 512 * 4 ||
		!Number.isFinite(strength) ||
		strength < 0 ||
		strength > 1
	)
		throw new RangeError("Invalid sequence LUT.");
	const samples = Array.from({ length: 256 }, (_, channel) => {
		const value = (channel * 63) / 255;
		const floor = Math.floor(value);
		const ceil = Math.ceil(value);
		return {
			floor,
			weight: Math.round((value - floor) * 256),
			fraction: value - floor,
			lower: ((floor & 7) * 64 + (floor >> 3) * 32768) * 4,
			upper: ((ceil & 7) * 64 + (ceil >> 3) * 32768) * 4,
		};
	});
	// The blue axis interpolates between 64 tiles after each filtered texel is quantized.
	function texel({ index, dx, dy }: { index: number; dx: number; dy: number }) {
		const a = lut[index] * (256 - dx) + (lut[index + 4] ?? 0) * dx;
		const b =
			(lut[index + 2048] ?? 0) * (256 - dx) + (lut[index + 2052] ?? 0) * dx;
		return Math.round((a * (256 - dy) + b * dy) / 4096) / 16;
	}
	return ({ input }: { input: Uint8Array }) => {
		if (!strength) return input;
		const result = new Uint8ClampedArray(input);
		for (let i = 0; i < input.length; i += 4) {
			const red = samples[input[i]];
			const green = samples[input[i + 1]];
			const blue = samples[input[i + 2]];
			const dx = red.weight;
			const dy = green.weight;
			const offset = (green.floor * 512 + red.floor) * 4;
			for (let c = 0; c < 3; c++) {
				const lo = texel({ index: blue.lower + offset + c, dx, dy });
				const hi = texel({ index: blue.upper + offset + c, dx, dy });
				const value = lo + (hi - lo) * blue.fraction;
				result[i + c] = input[i + c] + strength * (value - input[i + c]);
			}
		}
		return new Uint8Array(result.buffer);
	};
}

export function scaleSequenceInput({
	input,
	width,
	height,
	scale,
}: {
	input: Uint8Array;
	width: number;
	height: number;
	scale: number;
}) {
	if (
		!Number.isFinite(scale) ||
		scale <= 0 ||
		input.byteLength !== width * height * 4
	)
		throw new RangeError("Invalid sequence input scale.");
	const sample = sampler({ input, width, height });
	const result = new Uint8Array(input.length);
	for (let row = 0; row < height; row++) {
		const y = (row + 0.5 - height / 2) / scale + height / 2 - 0.5;
		for (let col = 0; col < width; col++) {
			const x = (col + 0.5 - width / 2) / scale + width / 2 - 0.5;
			for (let channel = 0; channel < 4; channel++)
				result[(row * width + col) * 4 + channel] = Math.round(
					sample({ x, y, channel })
				);
		}
	}
	return result;
}

export async function prepareSequenceMaterial({
	profile,
	width,
	height,
	secondaryValue,
	signal,
}: {
	profile: SequencePreset;
	width: number;
	height: number;
	secondaryValue?: number;
	signal: AbortSignal;
}) {
	if (profile.lut) {
		const lut = await imagePixels({
			profile,
			image: profile.lut,
			width: 512,
			height: 512,
			signal,
		});
		return createSequenceLut({ lut, strength: secondaryValue });
	}
	if (profile.underlay) {
		const frame = await imagePixels({
			profile,
			image: profile.underlay,
			width: profile.textureWidth,
			height: profile.textureHeight,
			signal,
		});
		const compose = createSequenceBlend({
			profile: { ...profile, blend: "screen" },
			width,
			height,
			secondaryValue,
		});
		return ({ input }: { input: Uint8Array }) => compose({ input, frame });
	}
	const scale = profile.inputScale;
	if (scale !== undefined)
		return ({ input }: { input: Uint8Array }) =>
			scaleSequenceInput({ input, width, height, scale });
}
