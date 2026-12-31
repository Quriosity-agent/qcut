import type { StabilizedSourceTransform } from "@/lib/stabilization/stabilization-plan";

interface Point {
	x: number;
	y: number;
}

/** Project the sampling grid into the tracked source, and displacement vectors back out. */
export function legWarpTransform({
	transform,
	width,
	height,
}: {
	transform: StabilizedSourceTransform;
	width: number;
	height: number;
}) {
	const [a, rawB, rawC, d, tx, ty] = transform.matrix;
	const sx = width / transform.width;
	const sy = height / transform.height;
	// Conjugate the decoded-pixel matrix by the portrait processing resize.
	const b = (rawB * sy) / sx;
	const c = (rawC * sx) / sy;
	const e = tx * sx;
	const f = ty * sy;
	const determinant = a * d - b * c;
	if (
		![a, b, c, d, e, f, determinant].every(Number.isFinite) ||
		determinant <= 0
	)
		throw new Error("Invalid stabilization matrix for tracked legs");
	return {
		sourcePoint: ({ x, y }: Point) => ({
			x: (d * (x - e) - c * (y - f)) / determinant,
			y: (a * (y - f) - b * (x - e)) / determinant,
		}),
		outputVector: ({ x, y }: Point) => ({
			x: a * x + c * y,
			y: b * x + d * y,
		}),
		outputBounds: ({
			left,
			top,
			right,
			bottom,
		}: {
			left: number;
			top: number;
			right: number;
			bottom: number;
		}) => {
			const xs = [left * a, right * a];
			const ys = [top * c, bottom * c];
			const xb = [left * b, right * b];
			const yd = [top * d, bottom * d];
			return {
				left: Math.min(...xs) + Math.min(...ys) + e,
				right: Math.max(...xs) + Math.max(...ys) + e,
				top: Math.min(...xb) + Math.min(...yd) + f,
				bottom: Math.max(...xb) + Math.max(...yd) + f,
			};
		},
	};
}
