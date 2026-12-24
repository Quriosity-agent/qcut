// Inverse projection below the large-angle transition. The curve is parameterized in half turns.
export function inverseLensCoefficients({
	turn,
}: {
	turn: number;
}): [number, number] {
	return [
		14.77 * turn ** 10 + 2.7 * turn ** 3,
		3.82 * turn ** 2.54 + 0.529 * turn,
	];
}
