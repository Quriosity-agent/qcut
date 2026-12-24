export function edgeFade({
	midpoint,
	softness = 0.5,
	aspect,
}: {
	midpoint: number;
	softness?: number;
	aspect: number;
}) {
	const limit = 0.96 - 0.7 * aspect;
	const tail = 1 - aspect;
	const factor =
		0.2 * limit <= tail
			? 1
			: 1 +
				((0.1 / Math.sqrt(aspect) - 1) * (0.2 * limit - tail)) / (limit - tail);
	const feather =
		softness *
		factor *
		(1 - 0.46508 * midpoint ** 5.21286 - 0.33492 * midpoint);
	const scale = -6.09 * aspect ** 0.881 + 0.86 + 5.33 * aspect;
	return [
		midpoint * (0.5 + 0.15 * midpoint) * (0.96 + 0.04 * scale),
		0.5 - 0.17 * feather * feather,
		1 / (0.38 * feather + 0.01),
	];
}
