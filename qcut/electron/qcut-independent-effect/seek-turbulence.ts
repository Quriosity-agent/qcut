export function roundLattice({ source }: { source: string }) {
	// One rounding of the lattice scale selects the same noise field as Metal.
	return source.replaceAll(
		/34\.532\s*\+\s*(evol\d)\s*\*\s*n2/g,
		"fma($1,n2,34.532)"
	);
}
export function turbulenceUniforms({
	scale,
	tile,
}: {
	scale: number;
	tile: number;
}) {
	return {
		u_Complexity: 1,
		u_Cycle: 100,
		u_Brightness: 0,
		u_Range: 0.3,
		u_Scale: [scale, scale],
		u_Offset: [0, 0],
		u_Rotate: 0,
		u_SubImpact: 0.6,
		u_SubScale: 56,
		u_SubRotate: 0,
		u_SubOffset: [0, 0],
		u_type: 0,
		u_fix_type: 0,
		motion_tile_type: tile,
	};
}
