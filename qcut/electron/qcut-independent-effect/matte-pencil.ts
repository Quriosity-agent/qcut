import { createContourReader } from "./matte-contours.js";
import { dilation } from "./matte-strip.js";

interface Grid {
	width: number;
	height: number;
}

export function softenContour({
	points,
	offset,
}: {
	points: readonly number[];
	offset: number;
}) {
	// The closing sample is excluded before both smoothing and arc-length measurement.
	const n = points.length - 2;
	if (n < 8) return new Float32Array();
	const path = new Float32Array(n);
	for (let i = 0; i < n; ++i) path[i] = points[i] + offset;
	// Each smoothing window sees the already updated tail of the preceding window.
	for (let i = 0; i < path.length; i += 2) {
		let x = 0,
			y = 0;
		for (let j = -6; j <= 6; j += 2) {
			const k = (i + j + path.length) % path.length;
			x += path[k];
			y += path[k + 1];
		}
		path[i] = x / 7;
		path[i + 1] = y / 7;
	}
	return path;
}

export function strokePairs({
	path,
	progress,
	grid,
	pad,
	slots,
	offset,
	strokeWidth = 8,
}: {
	path: Float32Array;
	strokeWidth?: number;
	progress: number;
	grid: Grid;
	pad: number;
	slots: Float32Array;
	offset: number;
}) {
	const n = path.length / 2;
	if (n < 4 || progress <= 0) return 0;
	const lengths = new Float32Array(n);
	let total = 0;
	for (let i = 0; i < n; i++) {
		const j = (i + 1) % n;
		lengths[i] = Math.hypot(
			path[2 * j] - path[2 * i],
			path[2 * j + 1] - path[2 * i + 1]
		);
		total += lengths[i];
	}
	if (!total) return 0;
	const limit = Math.min(1, progress) * total - 1e-10;
	const { width, height } = grid;
	const reach = (strokeWidth * width) / 2160;
	const scaleX = (width + 2 * pad) / width,
		scaleY = (height + 2 * pad) / height;
	let count = 0;
	let lastX = 0,
		lastY = 0;
	function vertex({
		x,
		y,
		toX,
		toY,
	}: {
		x: number;
		y: number;
		toX: number;
		toY: number;
	}) {
		const length = Math.hypot(toX - x, toY - y) + 1e-5;
		const ux = (toX - x) / length,
			uy = (toY - y) / length;
		const join = reach / (1 + lastX * ux + lastY * uy);
		const nx = -(lastY + uy) * join,
			ny = (lastX + ux) * join;
		const index = 4 * (offset + count);
		slots[index] = ((2 * (x + nx)) / (width + 2 * pad - 1) - 1) * scaleX;
		slots[index + 1] = (1 - (2 * (y + ny)) / (height + 2 * pad - 1)) * scaleY;
		slots[index + 2] = ((2 * (x - nx)) / (width + 2 * pad - 1) - 1) * scaleX;
		slots[index + 3] = (1 - (2 * (y - ny)) / (height + 2 * pad - 1)) * scaleY;
		count++;
		lastX = ux;
		lastY = uy;
	}
	let distance = 0;
	for (let i = 0; i < n && 4 * (offset + count + 2) <= slots.length; i++) {
		const j = (i + 1) % n;
		const x = path[2 * i],
			y = path[2 * i + 1],
			toX = path[2 * j],
			toY = path[2 * j + 1];
		const end = distance + lengths[i];
		if (end > limit && lengths[i] > 0) {
			const t = Math.max(0, (limit - distance) / lengths[i]);
			const ex = Math.fround(x + (toX - x) * t),
				ey = Math.fround(y + (toY - y) * t);
			vertex({ x, y, toX: ex, toY: ey });
			vertex({ x: ex, y: ey, toX, toY });
			break;
		}
		vertex({ x, y, toX, toY });
		distance = end;
	}
	return Math.max(0, count - 1);
}

export function pencilReader({
	width,
	height,
	strokeWidth = 8,
}: Grid & { strokeWidth?: number }) {
	if (!Number.isFinite(strokeWidth) || strokeWidth <= 0)
		throw new RangeError("Invalid contour width.");
	const grid = { width, height };
	const trace = createContourReader({ ...grid, portraitBorder: 0 });
	// Only ten pixels per side can be reached by a 20 px kernel. Keep the full 30 px border in projection space.
	const padded = { width: grid.width + 20, height: grid.height + 20 };
	const expanded = createContourReader({ ...padded, portraitBorder: 10 });
	const work = new Uint8Array(padded.width * padded.height);
	const grown = new Uint8Array(work.length);
	const filters = new Map<number, ReturnType<typeof dilation>>();
	return ({
		bytes,
		progress,
		spread,
		slots,
	}: {
		bytes: Uint8Array;
		progress: number;
		spread?: number;
		slots: Float32Array;
	}) => {
		if (
			!Number.isFinite(progress) ||
			(spread !== undefined && !Number.isFinite(spread)) ||
			slots.length % 4
		)
			throw new RangeError("Invalid pencil stroke data.");
		const raw = trace({ bytes })[0];
		if (!raw) return { inner: 0, outer: 0 };
		const path = softenContour({ points: raw.points, offset: 0 });
		const inner = strokePairs({
			path,
			strokeWidth,
			progress,
			grid,
			pad: 0,
			slots,
			offset: 0,
		});
		if (spread === undefined) return { inner, outer: 0 };
		const offset = inner + 1;
		if (spread < 1) {
			slots.copyWithin(offset * 4, 0, offset * 4);
			return {
				inner,
				outer: Math.max(0, Math.min(inner, slots.length / 4 - offset - 1)),
			};
		}
		const size = Math.min(20, Math.floor(spread));
		let filter = filters.get(size);
		if (!filter) {
			filter = dilation({ ...padded, size });
			filters.set(size, filter);
		}
		for (let i = 0; i < grid.height; i++)
			work.set(
				bytes.subarray(i * grid.width, (i + 1) * grid.width),
				(i + 10) * padded.width + 10
			);
		filter({ input: work, output: grown });
		const line = expanded({ bytes: grown })[0];
		const outer = line
			? strokePairs({
					path: softenContour({ points: line.points, offset: 20 }),
					strokeWidth,
					progress,
					grid,
					pad: 30,
					slots,
					offset,
				})
			: 0;
		return { inner, outer };
	};
}
