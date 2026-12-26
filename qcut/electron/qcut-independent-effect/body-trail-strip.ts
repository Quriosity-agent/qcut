export interface TrailPoint {
	x: number;
	y: number;
	z: number;
}
function difference({ a, b }: { a: TrailPoint; b: TrailPoint }) {
	return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}
function cross({ a, b }: { a: TrailPoint; b: TrailPoint }) {
	return {
		x: a.y * b.z - a.z * b.y,
		y: a.z * b.x - a.x * b.z,
		z: a.x * b.y - a.y * b.x,
	};
}
function dot({ a, b }: { a: TrailPoint; b: TrailPoint }) {
	return a.x * b.x + a.y * b.y + a.z * b.z;
}
export function trailDistance({ a, b }: { a: TrailPoint; b: TrailPoint }) {
	return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
function segment({ a, b }: { a: TrailPoint; b: TrailPoint }) {
	const vector = difference({ a: b, b: a });
	const scale = 0.025 / (Math.hypot(vector.x, vector.y) || 1);
	return {
		a,
		b,
		vector,
		length: trailDistance({ a, b }),
		nx: -vector.y * scale,
		ny: vector.x * scale,
	};
}
type Segment = ReturnType<typeof segment>;
function offset({
	s,
	side,
	end = false,
}: {
	s: Segment;
	side: number;
	end?: boolean;
}) {
	const origin = end ? s.b : s.a;
	return { x: origin.x + s.nx * side, y: origin.y + s.ny * side, z: origin.z };
}
function joint({
	prev,
	next,
	side,
}: {
	prev: Segment;
	next: Segment;
	side: number;
}) {
	const a = prev.vector,
		b = next.vector;
	const axis = cross({ a, b });
	const start = offset({ s: prev, side });
	const delta = difference({ a: offset({ s: next, side }), b: start });
	if (
		Math.abs(dot({ a, b })) > 0.99 * prev.length * next.length ||
		Math.abs(dot({ a: axis, b: delta })) >= 1e-5
	) {
		return {
			point: offset({ s: prev, side, end: true }),
			reverse: dot({ a, b }) < 0,
		};
	}
	// The renderer floors the squared cross product even on very short joins.
	const t =
		dot({ a: cross({ a: delta, b }), b: axis }) /
		Math.max(0.0001, dot({ a: axis, b: axis }));
	return {
		point: { x: start.x + a.x * t, y: start.y + a.y * t, z: start.z + a.z * t },
		reverse: false,
	};
}

export const TRAIL_NODES = 200;
export function trailStrip({
	nodes,
	alpha,
}: {
	nodes: readonly TrailPoint[];
	alpha: number;
}) {
	if (nodes.length > TRAIL_NODES) throw new RangeError("Too many trail nodes.");
	if (nodes.length < 2) return [];
	const pieces = nodes
		.slice(1)
		.map((b, index) => segment({ a: nodes[index], b }));
	const output = new Array<number>(nodes.length * 8);
	const flipped = new Set<number>();
	const edges = [1, -1].map((side) => {
		const points = [offset({ s: pieces[0], side })];
		for (let k = 1; k < pieces.length; k++) {
			const { point, reverse } = joint({
				prev: pieces[k - 1],
				next: pieces[k],
				side,
			});
			if (reverse) flipped.add(k + 1);
			points.push(point);
		}
		points.push(offset({ s: pieces[pieces.length - 1], side, end: true }));
		return points;
	});
	// Texture distance follows each side through sharp reversals, including depth.
	for (const side of [0, 1]) {
		let previous = edges[side][0],
			length = 0;
		const distances: number[] = [];
		for (let i = 0; i < nodes.length; i++) {
			const flip = flipped.has(i);
			const edge = flip ? 1 - side : side;
			const point = edges[edge][i];
			length += trailDistance({ a: point, b: previous });
			const k = i * 8 + edge * 4;
			output[k] = point.x;
			output[k + 1] = point.y;
			output[k + 2] = length;
			output[k + 3] = flip ? -1 - alpha : alpha;
			distances.push(k + 2);
			previous = point;
		}
		for (const k of distances) output[k] /= length || 1;
	}
	return output;
}
