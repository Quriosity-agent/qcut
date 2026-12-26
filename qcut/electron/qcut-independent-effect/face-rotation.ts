export type Vec = [number, number, number];
export type Basis = [Vec, Vec, Vec];
export function rotate({
	x = 0,
	y = 0,
	z = 0,
}: {
	x?: number;
	y?: number;
	z?: number;
}): Basis {
	const a = Math.cos(x);
	const b = Math.sin(x);
	const c = Math.cos(y);
	const d = Math.sin(y);
	const e = Math.cos(z);
	const f = Math.sin(z);
	return [
		[e * c, f * c, -d],
		[e * d * b - f * a, f * d * b + e * a, c * b],
		[e * d * a + f * b, f * d * a - e * b, c * a],
	];
}

export function rotateYXZ({
	x,
	y,
	z,
}: {
	x: number;
	y: number;
	z: number;
}): Basis {
	const [c, a, b] = rotate({ x: z, y: x, z: y });
	return [
		[a[1], a[2], a[0]],
		[b[1], b[2], b[0]],
		[c[1], c[2], c[0]],
	];
}
export function transform({
	axes: [a, b, c],
	point: [x, y, z],
}: {
	axes: Basis;
	point: Vec;
}): Vec {
	return [
		a[0] * x + b[0] * y + c[0] * z,
		a[1] * x + b[1] * y + c[1] * z,
		a[2] * x + b[2] * y + c[2] * z,
	];
}

export function rollBasis({ axes }: { axes: Basis }): Basis {
	// The capture discards quaternion X and Y without renormalizing W and Z.
	const c = (1 + axes[0][0] + axes[1][1] - axes[2][2]) / 2;
	const s = (axes[0][1] - axes[1][0]) / 2;
	return [
		[c, s, 0],
		[-s, c, 0],
		[0, 0, 1],
	];
}
