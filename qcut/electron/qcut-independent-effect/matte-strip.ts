import { createContourReader, type MatteContour } from "./matte-contours.js";

interface Point {
	x: number;
	y: number;
	fixed: boolean;
}
interface Section extends Point {
	dx: number;
	dy: number;
}
const border = 10;
const squared = ({ a, b }: { a: Point; b: Point }) =>
	(a.x - b.x) ** 2 + (a.y - b.y) ** 2;

// Keep only vertices where the 8-connected chain changes direction.
function corners({
	points,
	width,
	height,
}: {
	points: number[];
	width: number;
	height: number;
}) {
	const path: Point[] = [];
	const n = points.length;
	for (let i = n - 2; i >= 0; i -= 2) {
		const x = points[i] - border,
			y = points[i + 1] - border;
		const left = (i + n - 2) % n,
			right = (i + 2) % n;
		if (
			2 * points[i] === points[left] + points[right] &&
			2 * points[i + 1] === points[left + 1] + points[right + 1]
		)
			continue;
		path.push({
			x,
			y,
			fixed: x < 2 || y < 2 || width - x < 2 || height - y < 2,
		});
	}
	return path;
}

function smoothPath({ path, radius }: { path: Point[]; radius: number }) {
	if (!radius || path.length < 10) return path;
	const n = path.length;
	const blurred = path.map((point, i) => {
		if (point.fixed) return point;
		let x = 0,
			y = 0;
		for (let k = -radius; k <= radius; k++) {
			const p = path[(i + k + n) % n];
			x += p.x;
			y += p.y;
		}
		return {
			x: Math.fround(x / (radius * 2 + 1)),
			y: Math.fround(y / (radius * 2 + 1)),
			fixed: false,
		};
	});
	return blurred.filter((point, i) => {
		if (!i || i === n - 1) return false;
		if (point.fixed) return true;
		const start = blurred[(i - radius + n) % n];
		let previous = 0;
		for (let k = 1 - radius; k <= radius; k++) {
			const value = squared({ a: start, b: blurred[(i + k + n) % n] });
			if (value < previous) return false;
			previous = value;
		}
		return true;
	});
}

function section({
	before,
	center,
	after,
	radius,
}: {
	before: Point;
	center: Point;
	after: Point;
	radius: number;
}): Section {
	const a = Math.atan2(center.y - before.y, center.x - before.x);
	const b = Math.atan2(after.y - center.y, after.x - center.x);
	const angle = a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * 0.5;
	return {
		...center,
		dx: -Math.sin(angle) * radius,
		dy: Math.cos(angle) * radius,
	};
}

function crosses({ a, b }: { a: Section; b: Section }) {
	const x = b.x - a.x,
		y = b.y - a.y;
	const turn = a.dx * b.dy - a.dy * b.dx;
	const head = a.dx * y - a.dy * x,
		tail = b.dx * y - b.dy * x;
	return (head + turn) * tail < 0 || (head - turn) * tail < 0;
}

function outline({ path, radius }: { path: Point[]; radius: number }) {
	const n = path.length;
	const result = path.map((center, i) =>
		section({
			center,
			before: path[(i + n - 1) % n],
			after: path[(i + 1) % n],
			radius,
		})
	);
	// Merge folds at tight turns before emitting triangle pairs.
	for (let i = n - 3; i >= 2; i--) {
		const a = result[i - 1],
			b = result[i],
			c = result[i + 1];
		if (a.fixed || c.fixed || (!crosses({ a, b }) && !crosses({ a: b, b: c })))
			continue;
		const center = { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2, fixed: b.fixed };
		result.splice(
			i - 1,
			3,
			section({ before: result[i - 2], center, after: result[i + 2], radius })
		);
		i--;
	}
	return result;
}

interface Grid {
	width: number;
	height: number;
}
export function dilation({ width, height, size }: { size: number } & Grid) {
	const r = Math.floor(size / 2);
	const offsets: number[] = [];
	for (let y = -r; y < size - r; y++) {
		const dx = Math.round(Math.sqrt(r * r - y * y));
		for (let x = -dx; x <= Math.min(dx, size - 1 - r); x++)
			offsets.push(y * width + x);
	}
	return ({ input, output }: { input: Uint8Array; output: Uint8Array }) => {
		output.fill(0);
		for (let j = 0; j < width * height; j++) {
			if (!input[j]) continue;
			for (const off of offsets) output[j - off] = 1;
		}
	};
}

export function createStripReader({
	width,
	height,
	expand,
	radius,
	smooth,
}: Grid & { expand: number; radius: number; smooth: number }) {
	if (
		![width, height].every(
			(n) => Number.isSafeInteger(n) && n > 0 && n <= 416
		) ||
		!Number.isInteger(expand) ||
		expand < 0 ||
		expand > 8 ||
		!(radius > 0 && radius <= 16) ||
		!Number.isInteger(smooth) ||
		smooth < 0 ||
		smooth > 8
	)
		throw new RangeError("Invalid contour strip dimensions.");
	const grid = { width: width + border * 2, height: height + border * 2 };
	const reader = createContourReader(grid);
	const a = new Uint8Array(grid.width * grid.height),
		b = new Uint8Array(a.length);
	const kernels: ReturnType<typeof dilation>[] = [];
	for (let side = 2 * expand + 1; side > 1; side -= 5)
		kernels.push(dilation({ ...grid, size: Math.min(5, side) }));
	function paths({ bytes }: { bytes: Uint8Array }) {
		if (bytes.length !== width * height)
			throw new RangeError("Invalid contour strip mask.");
		a.fill(0);
		for (let j = 0; j < height; j++)
			a.set(
				bytes.subarray(j * width, (j + 1) * width),
				(j + border) * grid.width + border
			);
		let input = a;
		for (const kernel of kernels) {
			const output = input === a ? b : a;
			kernel({ input, output });
			input = output;
		}
		return reader({ bytes: input });
	}

	return ({ bytes, slots }: { bytes: Uint8Array; slots: Float32Array }) => {
		let count = 0;
		function pack({ line }: { line: MatteContour }) {
			const raw = corners({ points: line.points, width, height });
			const path = smoothPath({ path: raw, radius: smooth });
			if (path.length < 10) return;
			const curve = outline({ path, radius });
			if (curve.length < 10) return;
			const start = count;
			for (let i = 0; i < curve.length; i++) {
				const from = curve[i],
					to = curve[(i + 1) % curve.length];
				const steps = Math.min(
					4,
					Math.ceil(Math.sqrt(squared({ a: from, b: to })) / 4)
				);
				const direction = Math.atan2(from.dy, from.dx);
				const turn = Math.atan2(
					from.dx * to.dy - from.dy * to.dx,
					from.dx * to.dx + from.dy * to.dy
				);
				for (let k = 0; k < steps; k++) {
					if ((count + 2) * 5 > slots.length)
						throw new RangeError("Portrait contour exceeds strip capacity.");
					const phase = k / steps;
					const x = from.x + (to.x - from.x) * phase;
					const y = from.y + (to.y - from.y) * phase;
					const dx = Math.cos(direction + phase * turn) * radius;
					const dy = Math.sin(direction + phase * turn) * radius;
					const at = count * 5;
					slots[at] = (2 * (x - dx)) / width - 1;
					slots[at + 1] = 1 - (2 * (y - dy)) / height;
					slots[at + 2] = (2 * (x + dx)) / width - 1;
					slots[at + 3] = 1 - (2 * (y + dy)) / height;
					slots[at + 4] = 1;
					count++;
				}
			}
			if (count === start) return;
			// Close this component and skip the bridge to the next one.
			slots.copyWithin(count * 5, start * 5, start * 5 + 4);
			slots[count * 5 + 4] = 0;
			count++;
		}
		for (const line of paths({ bytes })) pack({ line });
		return count;
	};
}
