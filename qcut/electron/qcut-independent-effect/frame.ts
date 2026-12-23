import { createVignette } from "./vignette.js";
import { renderFade } from "./fade.js";
import type {
	JianyingEffectAdjustValue,
	JianyingEffectDefinition,
} from "../jianying-effect/jianying-effect-contract.js";
import { createMosaic } from "./mosaic.js";
import { independentEffectProfile } from "./profiles.js";

function mirror({
	input,
	width,
	height,
}: {
	input: Uint8Array;
	width: number;
	height: number;
}) {
	const output = new Uint8Array(input);
	const pixels = new Uint32Array(output.buffer);
	for (let y = 0; y < height; y++)
		pixels.subarray(y * width, (y + 1) * width).reverse();
	return output;
}

function barThickness({
	width,
	height,
	amount,
}: {
	width: number;
	height: number;
	amount: number;
}) {
	const ratio = Math.fround(height / width);
	let fraction = 5 / 18;
	if (ratio > Math.fround(1.55556)) fraction = 9 / 32;
	else if (ratio > Math.fround(1.11111)) fraction = 23 / 80;
	return Math.round(height * fraction * amount);
}

export function createIndependentEffectFrame({
	definition,
	width,
	height,
	adjustValues = [],
	vignette,
}: {
	definition: Pick<JianyingEffectDefinition, "effectId" | "packageHash">;
	width: number;
	height: number;
	adjustValues?: JianyingEffectAdjustValue[];
	vignette?: Omit<Parameters<typeof createVignette>[0], "width" | "height">;
}) {
	if (
		![width, height].every(
			(n) => Number.isInteger(n) && n >= 1 && n <= 16384
		) ||
		width * height > 4096 * 4096
	)
		throw new Error("Invalid independent effect dimensions.");
	const profile = independentEffectProfile(definition);
	const amount =
		adjustValues[0]?.value ?? (profile.kind === "vignette" ? 1 : 0.5);
	if (
		adjustValues.length > 1 ||
		(adjustValues.length &&
			(!profile.slider || adjustValues[0].key !== profile.slider)) ||
		!Number.isFinite(amount) ||
		amount < 0 ||
		amount > 1
	)
		throw new Error(`Invalid adjustment for ${profile.name}`);
	if (profile.kind === "vignette") {
		if (!vignette) throw new Error("Missing vignette texture.");
		const draw = createVignette({ ...vignette, width, height });
		return ({
			input,
		}: {
			input: Uint8Array;
			seconds?: number;
			duration?: number;
		}) => draw({ input, amount });
	}
	const dimensions = { width, height, amount };
	const mosaic =
		profile.kind === "mosaic" ? createMosaic(dimensions) : undefined;
	const barBytes = barThickness(dimensions) * width * 4;
	return ({
		input,
		seconds = 0,
		duration = 3,
	}: {
		input: Uint8Array;
		seconds?: number;
		duration?: number;
	}) => {
		if (input.byteLength !== width * height * 4)
			throw new Error("Unexpected RGBA frame size.");
		if (profile.slider === "effects_adjust_speed") {
			const frame = renderFade({
				variant: profile.kind,
				seconds,
				duration,
				width,
				height,
				input,
				speed: adjustValues[0]?.value,
			});
			return new Uint8Array(frame.buffer, frame.byteOffset, frame.byteLength);
		}
		if (mosaic) return mosaic({ input });
		if (profile.kind === "mirror") return mirror({ input, width, height });
		const output = new Uint8Array(input);
		for (let i = 0; i < barBytes; i += 4) {
			const bottom = output.length - barBytes + i;
			for (let c = 0; c < 3; c++) {
				output[i + c] = 0;
				output[bottom + c] = 0;
			}
		}
		return output;
	};
}
