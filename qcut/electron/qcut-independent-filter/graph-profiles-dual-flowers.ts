import type { IndependentGraphProfile } from "./graph-profiles.js";

// The local Swing model set returns a zero saliency plane for these packages.
// This opt-in does not cover installations with an active saliency script.
const flowers = [
	{
		resourceId: "7493076668009958668",
		version: "442fd0d11f067faeeb2c47e2500d30f7",
		title: "春日樱",
		controlHash:
			"25d2ebf51a2951522bcb90d53b1b79b3c82541bc0c14623dc7711098d8890975",
		assetHash:
			"7ece3f963c3ff127cd6b1aebd7de0702786c8b9b3f1870c648d4d278790b55ce",
	},
	{
		resourceId: "7493083101426453796",
		version: "b191ee0beaf4c5bd5ee0eb2be39758bc",
		title: "鲜花增色",
		controlHash:
			"5542a5707961a4adb6cc0da1fa1b7d6d2365b22671840ad84c5d0e83b76ba049",
		assetHash:
			"adfcbe0877b1563f6a858c4d3250104c46823cfc59c87abf03d53d8f6710fecf",
	},
] as const;

export function localFlowerProfiles({
	environment = process.env,
}: {
	environment?: NodeJS.ProcessEnv;
} = {}): readonly IndependentGraphProfile[] {
	if (environment.QCUT_FILTER_EMPTY_SALIENCY !== "1") return [];
	return flowers.map((entry) => ({
		...entry,
		kind: "skin-dual-lut",
		alphaWeighted: false,
		corner: 0.5,
		dualLut: {
			format: "tiled",
			backgroundPath: "image/bgFilter.png",
			skinPath: "image/skinFilter.png",
			backgroundStrength: 1,
			skinStrength: 1,
			clampAlpha: false,
			emptySaliency: true,
		},
	}));
}
