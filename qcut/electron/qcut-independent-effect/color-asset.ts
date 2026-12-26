import { checkProfiles, type EffectSelection } from "./availability.js";
import { ANIMATED_PRESETS } from "./animated-presets.js";
import { readEffectAsset, decodeEffectPng } from "./texture-asset.js";
const ramps = {
	"negative-orange": {
		"size": 1262,
		"sha256":
			"fdad9b3c9a5fc796c288f8abccf1e1f29a4f795c35bdd05fa4bab0af106e652e",
	},
	"negative-color": {
		"size": 1010,
		"sha256":
			"d2482cb45c0dd9ba59654c8a33c09a78ff61d922781c9c1b21d73af8ecf8842e",
	},
	"negative-blue": {
		"size": 1206,
		"sha256":
			"bd6b7bd5d0abcfec38605d69869adce7d4800422d653d09a0843177961f17690",
	},
	"negative-purple": {
		"size": 1320,
		"sha256":
			"bd375093b02d55f58565232ecf150edf4cb4e6415d3da2807bf7e74c6a359ebf",
	},
} as const;

type NegativeKind = keyof typeof ramps;

type ColorTexture = {
	kind: NegativeKind;
	effectId: string;
	packageHash: string;
};
function colorPng({
	profile,
	signal,
}: {
	profile: ColorTexture;
	signal?: AbortSignal;
}) {
	return readEffectAsset({
		...profile,
		...ramps[profile.kind],
		segments: ["amaz", "image", "ccc.png"],
		signal,
	});
}
export async function availableRamps(selection: EffectSelection = {}) {
	return checkProfiles({
		profiles: ANIMATED_PRESETS,
		selection,
		check: async ({ profile }) => {
			if (profile.family !== "color" || profile.kind === "chromatic-offset")
				return;
			if (await colorPng({ profile: { ...profile, kind: profile.kind } }))
				return profile.kind;
		},
	});
}
export async function decodeColorRamp({
	profile,
	signal,
}: {
	profile: ColorTexture;
	signal: AbortSignal;
}) {
	const bytes = await colorPng({ profile, signal });
	if (!bytes) throw new Error("Missing or invalid local QCut color ramp.");
	return decodeEffectPng({ bytes, pixels: 1024, signal });
}
