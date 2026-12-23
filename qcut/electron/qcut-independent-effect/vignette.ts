import { interpolatedAxis } from "./raster.js";
interface Dimensions {
	width: number;
	height: number;
}

interface VignetteTexture extends Dimensions {
	textureWidth: number;
	textureHeight: number;
	texture: Uint8Array;
}

interface Frame {
	input: Uint8Array;
	amount: number;
}

const f32 = Math.fround;

function checkDimensions({ width, height }: Dimensions) {
	if (
		!Number.isSafeInteger(width) ||
		!Number.isSafeInteger(height) ||
		width < 1 ||
		height < 1 ||
		!Number.isSafeInteger(width * height * 4)
	)
		throw new RangeError("Invalid vignette dimensions");
}

export function vignetteTextureName({ width, height }: Dimensions) {
	checkDimensions({ width, height });
	const ratio = f32(height * f32(1 / width));
	if (ratio > f32(1.55556)) return "9-16.png";
	if (ratio > f32(1.11111)) return "3-4.png";
	if (ratio > f32(0.88889)) return "1-1.png";
	if (ratio > 0.625) return "4-3.png";
	return "16-9.png";
}

function textureAxis({
	size,
	other,
	texels,
	reverse,
}: {
	size: number;
	other: number;
	texels: number;
	reverse: boolean;
}) {
	const axis = interpolatedAxis({ length: size, other });
	const start = new Uint32Array(size);
	const end = new Uint32Array(size);
	const weight = new Uint8Array(size);
	for (let i = 0; i < size; i++) {
		const at = reverse ? size - 1 - i : i;
		const uv = f32(axis[at] * texels) - 0.5;
		const fixed = Math.round(Math.max(0, Math.min(texels - 1, uv)) * 256);
		start[i] = Math.floor(fixed / 256);
		end[i] = Math.min(texels - 1, start[i] + 1);
		weight[i] = fixed % 256;
	}
	return { start, end, weight };
}

function vignetteMask({
	width,
	height,
	textureWidth,
	textureHeight,
	texture,
}: VignetteTexture) {
	checkDimensions({ width, height });
	checkDimensions({ width: textureWidth, height: textureHeight });
	if (texture.length !== textureWidth * textureHeight * 4)
		throw new RangeError("Invalid vignette texture length");
	// All five verified PNGs are black alpha masks.
	for (let i = 0; i < texture.length; i += 4) {
		if (texture[i] || texture[i + 1] || texture[i + 2])
			throw new Error("Expected a black vignette mask");
	}
	const xs = textureAxis({
		size: width,
		other: height,
		texels: textureWidth,
		reverse: false,
	});
	const ys = textureAxis({
		size: height,
		other: width,
		texels: textureHeight,
		reverse: true,
	});
	const mask = new Float32Array(width * height);
	for (let y = 0; y < height; y++) {
		const top = ys.start[y] * textureWidth;
		const bottom = ys.end[y] * textureWidth;
		const dy = ys.weight[y];
		for (let x = 0; x < width; x++) {
			const left = xs.start[x];
			const right = xs.end[x];
			const dx = xs.weight[x];
			const upper =
				texture[(top + left) * 4 + 3] * (256 - dx) +
				texture[(top + right) * 4 + 3] * dx;
			const lower =
				texture[(bottom + left) * 4 + 3] * (256 - dx) +
				texture[(bottom + right) * 4 + 3] * dx;
			// The native sampler resolves alpha in sixteenths of a byte.
			const alpha = Math.round((upper * (256 - dy) + lower * dy) / 4096);
			mask[y * width + x] = alpha / (255 * 16);
		}
	}
	return mask;
}

export function createVignette({ ...options }: VignetteTexture) {
	const mask = vignetteMask(options);
	const normalized = Float32Array.from({ length: 256 }, (_, i) => i / 255);
	return ({ input, amount }: Frame): Uint8Array => {
		if (input.length !== mask.length * 4)
			throw new RangeError("Invalid vignette frame length");
		if (!Number.isFinite(amount) || amount < 0 || amount > 1)
			throw new RangeError("Vignette amount must be in [0, 1]");
		const strength = f32(amount);
		const output = new Uint8ClampedArray(input.length);
		for (let p = 0; p < mask.length; p++) {
			const i = p * 4;
			const gain = 1 - f32(mask[p] * strength);
			output[i] = Math.round(f32(normalized[input[i]] * gain) * 255);
			output[i + 1] = Math.round(f32(normalized[input[i + 1]] * gain) * 255);
			output[i + 2] = Math.round(f32(normalized[input[i + 2]] * gain) * 255);
			const alpha = input[i + 3];
			output[i + 3] = alpha;
			if (alpha === 255) continue;
			// The effect-video host composites the rendered pass over its source.
			const base = 255 - Math.round((alpha * alpha) / 255);
			for (let j = i; j < i + 4; j++) {
				output[j] =
					Math.round((output[j] * alpha) / 255) +
					Math.round((input[j] * base) / 255);
			}
		}
		return new Uint8Array(output.buffer);
	};
}

export function renderVignette({
	input,
	amount,
	...options
}: VignetteTexture & Frame): Uint8Array {
	return createVignette(options)({ input, amount });
}
