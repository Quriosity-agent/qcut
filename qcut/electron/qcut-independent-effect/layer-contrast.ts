export function contrastUniforms({
	intensity: u_intensity,
	pivot: u_pivot,
}: {
	intensity: number;
	pivot: number;
}) {
	if (
		!Number.isFinite(u_intensity) ||
		u_intensity < 0 ||
		u_intensity > 2 ||
		!Number.isFinite(u_pivot) ||
		u_pivot < 0 ||
		u_pivot > 1
	)
		throw new RangeError("Invalid contrast controls.");
	const a = Math.exp(8.33 * u_intensity - 12.16) + 5.82 * u_intensity - 1.72;
	const u_pivotSlope = a / 4;
	const endpoint = ({ x }: { x: number }) => {
		const p = 1 / (1 + Math.exp(-a * (x - u_pivot)));
		return {
			value: x - (p + u_pivot - 0.5),
			slope: u_pivotSlope - a * p * (1 - p),
		};
	};
	const left = endpoint({ x: 0 }),
		right = endpoint({ x: 1 });
	return {
		u_intensity,
		u_pivot,
		u_xFactor: a,
		u_pivotSlope,
		u_leftSlopeDiff: left.slope,
		u_rightSlopeDiff: right.slope,
		u_leftDiff: left.value,
		u_rightDiff: right.value,
	};
}
