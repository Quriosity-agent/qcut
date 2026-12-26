// These camera compositions trim ten microseconds from the loop end.
// Keep the trim inside the modulo so it accumulates once per cycle.
export const TRIMMED_CAMERA_PERIOD = 3 - 1e-5;

export function ease({
	keys,
	t,
	flat = false,
	iterations = 10,
}: {
	keys: readonly number[];
	t: number;
	flat?: boolean;
	iterations?: number;
}) {
	const [a, b, c, d] = keys;
	let lo = 0,
		hi = 1;
	const point = ({ u, v, x }: { u: number; v: number; x: number }) =>
		x * (3 * (1 - x) * ((1 - x) * u + x * v) + x * x);
	for (let j = 0; j < iterations; j++) {
		const m = (lo + hi) * 0.5;
		if (point({ u: a, v: c, x: m }) > t) hi = m;
		else lo = m;
	}
	const m = (lo + hi) * 0.5;
	return point({ u: b, v: d, x: m }) - (flat ? m * m * m : 0);
}

// Equal steps in arc length avoid drifting at camera reversals. Keep
// the same 200 chords and ten easing bisections as the animation clock.
export function cameraPath({
	start: x,
	end: a,
	a: p,
	b: q,
	y = 0.5,
	finishY: b = 0.5,
	controlY,
}: {
	start: number;
	end: number;
	a: number;
	b: number;
	y?: number;
	finishY?: number;
	controlY?: readonly [number, number];
}) {
	// Stationary keys have zero arc length. Extrapolating through the epsilon
	// denominator magnifies one-ulp math library differences into visible jitter.
	if (
		x === a &&
		x === p &&
		x === q &&
		y === b &&
		(!controlY || controlY.every((v) => v === y))
	)
		return () => ({ x, y });
	const curve = ({ u }: { u: number }) => ({
		x: x * (1 - u) ** 3 + 3 * u * (1 - u) * ((1 - u) * p + u * q) + a * u ** 3,
		y: controlY
			? y * (1 - u) ** 3 +
				3 * u * (1 - u) * ((1 - u) * controlY[0] + u * controlY[1]) +
				b * u ** 3
			: y + (b - y) * u * u * (3 - 2 * u),
	});
	let prior = curve({ u: 0 });
	const lengths = [0];
	for (let j = 1; j <= 200; j++) {
		const point = curve({ u: j / 200 });
		lengths.push(
			lengths[j - 1] + Math.hypot(point.x - prior.x, point.y - prior.y)
		);
		prior = point;
	}
	const arc = lengths.map((len) => len / (lengths[200] + 1e-6));
	return ({ factor: v }: { factor: number }) => {
		let k = arc.findIndex((z) => z >= v);
		if (k < 0) k = 200;
		const i = Math.max(0, k - 1);
		return curve({ u: (i + (v - arc[i]) / (arc[k] - arc[i] + 1e-6)) / 200 });
	};
}
