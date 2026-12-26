import type { EffectSelection } from "./availability.js";
import { availableVision } from "./vision-session.js";
import { availableTemplates } from "./multi-input-material.js";
import { availableLumi } from "./lumi-material.js";
import { availableSequences } from "./sequence-stream.js";
import { availablePlates } from "./plate-stream.js";
import { availableRamps } from "./color-asset.js";
import { readEffectAsset, decodeEffectPng } from "./texture-asset.js";
import { independentEffectLibrary, VIGNETTE } from "./profiles.js";
import { vignetteTextureName } from "./vignette.js";

// The five aspect-specific PNGs in this revision have identical bytes.
const EXPECTED_PNG =
	"54e5c8cb0167e4e96e02f9e255e0422b49840d90e14d1578d0b323405709acd6";
async function maskPng({
	name,
	signal,
}: {
	name: string;
	signal?: AbortSignal;
}) {
	return readEffectAsset({
		...VIGNETTE,
		segments: ["amazingfeature", "texture", "fullScreen", name],
		signal,
		size: 39978,
		sha256: EXPECTED_PNG,
	});
}
export async function discoverIndependentEffects(
	selection: EffectSelection = {}
) {
	const { effectIds, signal } = selection;
	signal?.throwIfAborted();
	const needsMask = !effectIds || effectIds.has(VIGNETTE.effectId);
	const masks = needsMask
		? await Promise.all(
				["9-16", "3-4", "1-1", "4-3", "16-9"].map((ratio) =>
					maskPng({ name: ratio + ".png", signal })
				)
			)
		: [];
	const library = independentEffectLibrary({
		vignetteInstalled: needsMask && masks.every(Boolean),
		ramps: await availableRamps(selection),
		plates: await availablePlates(selection),
		sequences: await availableSequences(selection),
		lumi: await availableLumi(selection),
		templates: await availableTemplates(selection),
		vision: await availableVision(selection),
	});
	if (!effectIds) return library;
	return {
		...library,
		effects: library.effects.filter(({ effectId }) => effectIds.has(effectId)),
	};
}
export async function decodeVignette({
	width,
	height,
	signal,
}: {
	width: number;
	height: number;
	signal: AbortSignal;
}) {
	const bytes = await maskPng({
		name: vignetteTextureName({ width, height }),
		signal,
	});
	if (!bytes) throw new Error("Missing or invalid local QCut vignette mask.");
	const texture = await decodeEffectPng({ bytes, pixels: 720 * 720, signal });
	return { texture, textureWidth: 720, textureHeight: 720 };
}
