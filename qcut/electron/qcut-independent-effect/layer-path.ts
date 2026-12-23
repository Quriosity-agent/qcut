import { cubic } from "./seek-keyframes.js";

// The composition clock advances by distance. A short control handle must not
// slow the layer on its way into or out of a spatial key.
export function layerPath({
	points,
	dimensions,
}: {
	points: readonly number[][];
	dimensions: number;
}) {
	if (
		points.length !== 4 ||
		![2, 3].includes(dimensions) ||
		points.some(
			(p) => p.length < dimensions || p.some((v) => !Number.isFinite(v))
		)
	)
		throw new Error("Invalid layer path.");
	const [start, end, outgoing, incoming] = points;
	const position = ({ axis, t }: { axis: number; t: number }) =>
		cubic({
			a: start[axis],
			b: outgoing[axis],
			c: incoming[axis],
			d: end[axis],
			t,
		});
	const lengths = new Float64Array(201);
	const previous = start.slice(0, dimensions);
	for (let j = 1; j <= 200; j++) {
		let squared = 0;
		for (let axis = 0; axis < dimensions; axis++) {
			const current = position({ axis, t: j / 200 });
			squared += (current - previous[axis]) ** 2;
			previous[axis] = current;
		}
		lengths[j] = lengths[j - 1] + Math.sqrt(squared);
	}
	const total = lengths[200] + 1e-6;
	if (!Number.isFinite(total)) throw new Error("Invalid layer path length.");
	for (let j = 1; j <= 200; j++) lengths[j] /= total;
	return ({ axis, progress }: { axis: number; progress: number }) => {
		if (progress <= 0) return start[axis];
		if (progress >= 1) return end[axis];
		let a = 0,
			b = 200;
		while (b - a > 1) {
			const mid = (a + b) >>> 1;
			if (lengths[mid] >= progress) b = mid;
			else a = mid;
		}
		const t =
			(a + (progress - lengths[a]) / (lengths[b] - lengths[a] + 1e-6)) / 200;
		return position({ axis, t });
	};
}
