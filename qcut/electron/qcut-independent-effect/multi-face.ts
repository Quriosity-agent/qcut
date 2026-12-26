import type { SeekFaceProfile } from "./seek-face.js";

const halo = "7399499074409385250";
const diffuseLight = "7399498343891619124";
const dualCaptures = new Set([
	halo,
	diffuseLight,
	"7399497823823154432", // paired horns
]);

// The Lua scene contains five entities. Native draws only two captures,
// in publication order even when the subjects exchange depth.
export function multiFaceEnabled({ effectId }: { effectId: string }) {
	return dualCaptures.has(effectId);
}

// The second slot owns its own authored offset and initial orientation.
export function secondaryFaceProfile({
	profile,
}: {
	profile: SeekFaceProfile;
}): SeekFaceProfile | undefined {
	if (!multiFaceEnabled(profile)) return;
	if (profile.effectId === diffuseLight)
		return {
			...profile,
			rig: {
				...profile.rig,
				tilt: [-0.241934, 0.074747],
				offset: [0.132, 0.556, -1.349159],
			},
		};
	if (profile.effectId !== halo) return profile;
	return {
		...profile,
		rig: { ...profile.rig, follow: [-0.0845929, -0.1042966] },
	};
}
