// Inverse projection in half turns, with separate fits near the 180 degree pole.
export function inverseLensCoefficients({
	turn,
}: {
	turn: number;
}): [number, number] {
	const t = Math.min(1, Math.max(0, turn));
	const k2 = 3.82 * t ** 2.54 + 0.529 * t;
	if (t >= 179.9 / 180) return [(33162 * (t - 179.9 / 180)) ** 4 + 2443.4, k2];
	if (t >= 178 / 180) return [(658.399 * (t - 178 / 180)) ** 4 + 110.58, k2];
	if (t > 150 / 180) return [218.48 * t ** 73.79 - 54.266 + 69.83 * t, k2];
	return [14.77 * t ** 10 + 2.7 * t ** 3, k2];
}

// The horizontal barrel presets stay within the first calibration interval.
export function barrelCoefficients({
	turn,
}: {
	turn: number;
}): [number, number] {
	return [0, 22.759 * turn ** 3.167 + 0.431 * turn];
}
