import { portraitMaskLimit } from "../qcut-independent-filter/portrait-mask-layout.js";
interface Grid {
	width: number;
	height: number;
}
export interface MatteContour {
	// Interleaved, top-left mask coordinates. A one-pixel bridge can be visited twice.
	points: number[];
	minX: number;
	maxX: number;
	minY: number;
	maxY: number;
}

export function createContourReader({
	width,
	height,
	portraitBorder,
	kira = false,
}: Grid & { portraitBorder?: 0 | 10; kira?: boolean }) {
	const invalidSize =
		portraitBorder === undefined
			? width * height > (kira ? 1920 * 1080 : 65536)
			: (portraitBorder !== 0 && portraitBorder !== 10) ||
				Math.min(width, height) !== 128 + 2 * portraitBorder ||
				Math.max(width, height) >
					portraitMaskLimit({ portraitEffect: true }) + 2 * portraitBorder;

	if (
		!Number.isSafeInteger(width) ||
		!Number.isSafeInteger(height) ||
		width < 1 ||
		height < 1 ||
		invalidSize
	)
		throw new RangeError("Invalid portrait contour dimensions.");
	const pitch = width + 2;
	const cells = new Uint8Array(pitch * (height + 2));
	const queue = new Int32Array(cells.length);
	const around = [
		-1,
		pitch - 1,
		pitch,
		pitch + 1,
		1,
		1 - pitch,
		-pitch,
		-1 - pitch,
	];
	const adjacent = [-1, 1, pitch, -pitch];
	const solid = 1,
		outside = 2,
		traced = 3;
	function markExterior() {
		let end = 1;
		queue[0] = 0;
		cells[0] = outside;
		// The one-pixel margin joins the exterior on all four sides. A hole has no outside neighbor.
		for (let j = 0; j < end; j++) {
			const i = queue[j];
			for (const direction of adjacent) {
				const neighbor = i + direction;
				if (cells[neighbor] !== 0) continue;
				cells[neighbor] = outside;
				queue[end++] = neighbor;
			}
		}
	}
	function trace({ start }: { start: number }): MatteContour {
		let current = start,
			heading = 0,
			firstNeighbor = -1;
		let minX = width,
			maxX = -1,
			minY = height,
			maxY = -1;
		const points: number[] = [];
		for (;;) {
			let next = -1;
			for (let j = 0; j < 8; j++) {
				const direction = (heading + j) & 7;
				const candidate = current + around[direction];
				if (!(cells[candidate] & solid)) continue;
				next = candidate;
				// Resume just past the incoming edge, starting at the west neighbor of the seed.
				heading = (direction + 5) & 7;
				break;
			}
			// A repeat of the first directed edge closes a contour, including self-touching outlines.
			if (current === start && next === firstNeighbor && firstNeighbor !== -1)
				break;
			const x = (current % pitch) - 1,
				y = Math.floor(current / pitch) - 1;
			points.push(x, y);
			minX = Math.min(minX, x);
			maxX = Math.max(maxX, x);
			minY = Math.min(minY, y);
			maxY = Math.max(maxY, y);
			cells[current] = traced;
			if (next === -1) break;
			if (firstNeighbor === -1) firstNeighbor = next;
			current = next;
		}
		return { points, minX, maxX, minY, maxY };
	}
	return ({ bytes }: { bytes: Uint8Array }) => {
		if (bytes.length !== width * height)
			throw new RangeError("Invalid portrait contour mask.");
		cells.fill(0);
		let count = 0;
		for (let y = 0; y < height; y++) {
			const row = (y + 1) * pitch + 1;
			for (let x = 0; x < width; x++) {
				if (!bytes[y * width + x]) continue;
				cells[row + x] = solid;
				count++;
			}
		}
		const contours: MatteContour[] = [];
		if (!count) return contours;
		markExterior();
		for (let start = pitch + 1; start < cells.length - pitch; start++) {
			if (cells[start] === solid && cells[start - 1] === outside)
				contours.push(trace({ start }));
		}
		// The native contour list prepends components in raster discovery order.
		return contours.reverse();
	};
}

// CHAIN_APPROX_SIMPLE keeps each change of direction in an eight-connected chain.
export function contourCorners({ points }: Pick<MatteContour, "points">) {
	const n = points.length;
	const result: number[] = [];
	for (let i = 0; i < n; i += 2) {
		const left = (i + n - 2) % n,
			right = (i + 2) % n;
		if (
			2 * points[i] === points[left] + points[right] &&
			2 * points[i + 1] === points[left + 1] + points[right + 1]
		)
			continue;
		result.push(points[i], points[i + 1]);
	}
	return result;
}
