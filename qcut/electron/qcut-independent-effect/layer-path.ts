// The composition clock advances by distance. A short control handle must not
// slow the layer on its way into or out of a spatial key.
export function layerPath({
	points,
	dimensions,
	fullRangeOnMiss = false,
}: {
	points: readonly number[][];
	dimensions: number;
	fullRangeOnMiss?: boolean;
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
	// A stationary path can extrapolate beyond its last length sample. Keep the
	// original power grouping so cancellation gives the same subpixel offsets.
	const position = ({ axis, t }: { axis: number; t: number }) => {
		const u = 1 - t;
		const u2 = u * u;
		const t2 = t * t;
		return (
			start[axis] * (u2 * u) +
			3 * outgoing[axis] * u2 * t +
			3 * incoming[axis] * u * t2 +
			end[axis] * (t2 * t)
		);
	};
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
		// Some AE scripts leave both bounds untouched when the normalized
		// length table ends just below the requested progress.
		const missed = fullRangeOnMiss && progress > lengths[b];
		while (!missed && b - a > 1) {
			const mid = (a + b) >>> 1;
			if (lengths[mid] >= progress) b = mid;
			else a = mid;
		}
		const t =
			a / 200 +
			(0.005 * (progress - lengths[a])) / (lengths[b] - lengths[a] + 1e-6);
		return position({ axis, t });
	};
}
