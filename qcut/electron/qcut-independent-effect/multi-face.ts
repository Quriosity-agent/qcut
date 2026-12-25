const dualCaptures = new Set([
	"7399499074409385250", // angel halo
	"7399497823823154432", // paired horns
]);

// The Lua scene contains five entities. Native draws only two captures,
// in publication order even when the subjects exchange depth.
export function multiFaceEnabled({ effectId }: { effectId: string }) {
	return dualCaptures.has(effectId);
}
