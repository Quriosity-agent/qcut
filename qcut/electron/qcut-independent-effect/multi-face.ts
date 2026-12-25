import type { SeekFaceProfile } from "./seek-face.js";

const halo = "7399499074409385250";
const dualCaptures = new Set([
	halo,
	"7399497823823154432", // paired horns
]);

// The Lua scene contains five entities. Native draws only two captures,
// in publication order even when the subjects exchange depth.
export function multiFaceEnabled({ effectId }: { effectId: string }) {
	return dualCaptures.has(effectId);
}

// The halo's second entity starts at a different Euler angle. Once captured,
// both children cancel their own previous parent pose.
export function secondaryFaceProfile({
	profile,
}: {
	profile: SeekFaceProfile;
}): SeekFaceProfile | undefined {
	if (!multiFaceEnabled(profile)) return;
	if (profile.effectId !== halo) return profile;
	return {
		...profile,
		rig: { ...profile.rig, follow: [-0.0845929, -0.1042966] },
	};
}
