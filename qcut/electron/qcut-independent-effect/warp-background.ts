import {
	gridPoints,
	interval,
	projectTriangles,
	type WarpGrid,
} from "./warp-map.js";

const rimIndices = [
	...Array.from({ length: 33 }, (_, i) => i),
	152,
	153,
	154,
	110,
	182,
	183,
	184,
	107,
	185,
	186,
	187,
	108,
	188,
	189,
	190,
	106,
	191,
	192,
	193,
	109,
	151,
	150,
	149,
];
const count = rimIndices.length;
const steps = 4;
// Temporal history lives on a fixed lattice even when the face grid loses an outer strip.
const side = 75;
function topology() {
	const indices: number[] = [];
	for (let i = 0; i < count; i++) indices.push(0, i + 1, ((i + 1) % count) + 1);
	for (let k = 0; k < steps; k++) {
		for (let i = 0; i < count; i++) {
			const a = k * count + i + 1,
				b = k * count + ((i + 1) % count) + 1;
			indices.push(a, a + count, b + count, a, b, b + count);
		}
	}
	return Uint16Array.from(indices);
}
const triangles = topology();
function radial({ xy }: { xy: Float32Array }) {
	let x = 0,
		y = 0;
	for (let i = 0; i < count; i++) {
		x += xy[i * 2];
		y += xy[i * 2 + 1];
	}
	x /= count;
	y /= count;
	let radius = 0;
	const rays = new Float32Array(xy.length);
	for (let i = 0; i < xy.length; i += 2) {
		const dx = xy[i] - x,
			dy = xy[i + 1] - y,
			d = Math.max(1e-6, Math.hypot(dx, dy));
		rays[i] = dx / d;
		rays[i + 1] = dy / d;
		radius += d;
	}
	return { x, y, rays, radius: radius / count };
}

interface Dimensions {
	width: number;
	height: number;
}
function sample({
	grid,
	values,
	points,
	linear,
}: {
	grid: WarpGrid;
	values: Float32Array;
	points: Float32Array;
	linear: boolean;
}) {
	const { x, y } = grid;
	const result = new Float32Array(points.length);
	for (let i = 0; i < points.length; i += 2) {
		const px = points[i],
			py = points[i + 1];
		const u = interval({ axis: x, value: px }),
			v = interval({ axis: y, value: py });
		const tx = (px - x[u]) / (x[u + 1] - x[u] || 1),
			ty = (py - y[v]) / (y[v + 1] - y[v] || 1);
		const idx = (v * x.length + u) * 2;
		for (let j = 0; j < 2; j++) {
			const a = values[idx + j],
				b = values[idx + 2 + j];
			const c = values[idx + x.length * 2 + j],
				d = values[idx + x.length * 2 + 2 + j];
			if (linear) {
				const top = a + (b - a) * tx,
					bottom = c + (d - c) * tx;
				result[i + j] = top + (bottom - top) * ty;
			} else {
				result[i + j] =
					a +
					(d - a) * Math.min(tx, ty) +
					(tx > ty ? (b - a) * (tx - ty) : (c - a) * (ty - tx));
			}
		}
	}
	return result;
}

function distanceBands({
	bounds,
	rays,
	grid,
	spacing,
	levels,
}: {
	bounds: Float32Array;
	rays: Float32Array;
	grid: WarpGrid;
	spacing: number;
	levels: number;
}) {
	const bands = new Int16Array(grid.xy.length / 2).fill(-1);
	const outline = new Float32Array(bounds.length);
	for (let k = 0; k < levels; k++) {
		for (let i = 0; i < outline.length; i++)
			outline[i] = bounds[i] + k * spacing * rays[i];
		for (let col = 0; col < grid.x.length; col++) {
			const x = grid.x[col];
			let top = Infinity,
				bottom = -Infinity;
			let crossings = 0;
			for (let i = 0; i < outline.length; i += 2) {
				const j = (i + 2) % outline.length;
				const dx = Math.fround(outline[j] - outline[i]);
				if (Math.abs(dx) < 1e-6 || (outline[i] - x) * (outline[j] - x) > 0)
					continue;
				const t = Math.fround(Math.fround(x - outline[i]) / dx);
				const dy = Math.fround(outline[j + 1] - outline[i + 1]);
				const y = Math.fround(outline[i + 1] + Math.fround(t * dy));
				top = Math.min(top, y);
				bottom = Math.max(bottom, y);
				crossings++;
			}
			if (crossings < 2) continue;
			const start = Math.fround(top - 1e-6);
			const end = Math.fround(bottom + 1e-6);
			let first = 0,
				last = grid.y.length - 1;
			while (first < grid.y.length && grid.y[first] <= start) first++;
			while (last >= 0 && grid.y[last] >= end) last--;
			// The native lower-bound search returns -1 on a miss, clamped to row zero even below the image.
			if (first === grid.y.length) first = 0;
			for (let row = first; row <= last; row++) {
				const idx = row * grid.x.length + col;
				if (bands[idx] !== -1) break;
				bands[idx] = k;
			}
			for (let row = last; row >= first; row--) {
				const idx = row * grid.x.length + col;
				if (bands[idx] !== -1) break;
				bands[idx] = k;
			}
		}
	}
	return bands;
}
interface History {
	positions: Float32Array;
	bands: Int16Array;
}
function stabilize({
	positions,
	bands,
	weights,
	history,
}: History & { weights: Float32Array; history: History[] }) {
	for (let i = 0; i < bands.length; i++) {
		if (bands[i] === 0) continue;
		let n = 0,
			x = 0,
			y = 0;
		for (let k = history.length - 1; k >= 0; k--) {
			const previous = history[k];
			if (previous.bands[i] === 0) break;
			x += previous.positions[i * 2];
			y += previous.positions[i * 2 + 1];
			n++;
		}
		if (n === 0) continue;
		const w = bands[i] < 0 ? 0.25 : weights[bands[i]];
		positions[i * 2] = positions[i * 2] * w + (x * (1 - w)) / n;
		positions[i * 2 + 1] = positions[i * 2 + 1] * w + (y * (1 - w)) / n;
	}
	history.push({ positions, bands });
	if (history.length > 3) history.shift();
}
function clip({
	points,
	width,
	height,
}: Dimensions & { points: Float32Array }) {
	for (let i = 0; i < points.length; i += 2) {
		points[i] = Math.max(1, Math.min(width - 1, points[i]));
		points[i + 1] = Math.max(1, Math.min(height - 1, points[i + 1]));
	}
	return points;
}
interface Rings extends Dimensions {
	bounds: Float32Array;
	warped: Float32Array;
	center: ReturnType<typeof radial>;
	bands: Int16Array;
	weights: Float32Array;
	grid: WarpGrid;
	values: Float32Array;
}

function buildRings({
	bounds,
	warped,
	center,
	width,
	height,
	bands,
	weights,
	grid,
	values,
}: Rings) {
	const source = new Float32Array(2 + 2 * count * (steps + 1)),
		target = source.slice();
	const pivot = radial({ xy: warped });
	source[0] = pivot.x;
	source[1] = pivot.y;
	target.set(source.subarray(0, 2));
	const edge = new Float32Array(bounds.length);
	for (let i = 0; i < bounds.length; i += 2) {
		const dx = bounds[i] - center.x,
			dy = bounds[i + 1] - center.y;
		const sx = dx === 0 ? Infinity : ((dx > 0 ? width : 0) - center.x) / dx;
		const sy = dy === 0 ? Infinity : ((dy > 0 ? height : 0) - center.y) / dy;
		const scale = Math.min(sx, sy);
		const x = center.x + dx * scale,
			y = center.y + dy * scale;
		edge[i] = x;
		edge[i + 1] = y;
	}
	// Falloff is sampled at the screen edges in the deformed grid, independently of the rim.
	const shifted = sample({ grid, values, points: edge, linear: false });
	for (let i = 0; i < edge.length; i += 2) {
		const x = edge[i],
			y = edge[i + 1];
		const col = Math.max(
			0,
			Math.min(side - 1, Math.trunc((x * (side - 1)) / width))
		);
		const row = Math.max(
			0,
			Math.min(side - 1, Math.trunc((y * (side - 1)) / height))
		);
		const band = bands[row * side + col];
		const amount = band < 0 ? 0 : weights[band];
		const endX =
			band < 0
				? x
				: Math.max(1, Math.min(width - 1, x + (shifted[i] - x) * amount));
		const endY =
			band < 0
				? y
				: Math.max(1, Math.min(height - 1, y + (shifted[i + 1] - y) * amount));
		for (let k = 0; k <= steps; k++) {
			const j = 2 + i + 2 * count * k;
			const t = k / steps;
			source[j] = bounds[i] + (x - bounds[i]) * t;
			source[j + 1] = bounds[i + 1] + (y - bounds[i + 1]) * t;
			target[j] = warped[i] + (endX - warped[i]) * t;
			target[j + 1] = warped[i + 1] + (endY - warped[i + 1]) * t;
		}
	}
	return { source, target };
}

export function backgroundWarp({ width, height }: Dimensions) {
	const history: History[] = [];
	const fixed = gridPoints({
		x: Float32Array.from({ length: side }, (_, i) => (width * i) / (side - 1)),
		y: Float32Array.from({ length: side }, (_, i) => (height * i) / (side - 1)),
	});
	const spacing = Math.max(width, height) / (side - 1);
	let frames = 0;
	let track: number | undefined;
	let remaining = 0;
	let previous: Float32Array | undefined;
	function reset() {
		history.length = 0;
		frames = 0;
		track = undefined;
		remaining = 0;
		previous = undefined;
	}
	// A short loss restarts the visibility ramp. The same track still owns the short position history.
	function lose() {
		if (track === undefined) return reset();
		frames = 0;
	}
	function apply({
		trackId,
		grid,
		support,
		values,
	}: {
		trackId?: number;
		grid: WarpGrid;
		support: Float32Array;
		values: Float32Array;
	}) {
		if (trackId !== track) {
			if (track !== undefined && frames > 0) remaining = steps;
			history.length = 0;
			track = trackId;
		}
		const bounds = new Float32Array(2 * count);
		for (const [j, i] of rimIndices.entries()) {
			bounds[j * 2] = support[i * 2];
			bounds[j * 2 + 1] = support[i * 2 + 1];
		}
		const normal = radial({ xy: bounds });
		for (let i = 0; i < bounds.length; i++)
			bounds[i] += normal.rays[i] * spacing * 0.5;
		const center = radial({ xy: bounds });
		const levels = Math.min(
			side,
			Math.max(4, Math.trunc((center.radius * (side - 1)) / (width + height)))
		);
		const weights = Float32Array.from(
			{ length: levels },
			(_, i) => (1 + ((Math.cbrt(0.25) - 1) * i) / (levels - 1)) ** 3
		);
		const bands = distanceBands({
			bounds,
			rays: center.rays,
			grid: fixed,
			spacing,
			levels,
		});
		const clipped = clip({ points: bounds.slice(), width, height });
		const warped = clip({
			points: sample({ grid, values, points: clipped, linear: false }),
			width,
			height,
		});
		const { source, target } = buildRings({
			bounds: clipped,
			warped,
			center: radial({ xy: clipped }),
			width,
			height,
			bands,
			weights,
			grid,
			values,
		});
		if (!source.every(Number.isFinite) || !target.every(Number.isFinite)) {
			reset();
			return values;
		}
		let positions = projectTriangles({
			source,
			target,
			triangles,
			points: fixed.xy,
			width,
			height,
		}).xy;
		stabilize({ positions, bands, weights, history });
		// A handoff mixes the last displayed lattice without contaminating the new face's history.
		if (remaining > 0 && previous) {
			const rings = Math.trunc(2.5 * levels);
			const transition = distanceBands({
				bounds,
				rays: center.rays,
				grid: fixed,
				spacing,
				levels: rings,
			});
			positions = positions.slice();
			for (let i = 0; i < positions.length; i++) {
				const ring = transition[i >> 1];
				const weight =
					(remaining / steps) * (ring < 0 ? 1 : ring / (rings - 1));
				positions[i] += (previous[i] - positions[i]) * weight;
			}
			remaining--;
		}
		if (trackId !== undefined) previous = positions;
		const blend = frames / steps;
		frames = Math.min(steps, frames + 1);
		if (!blend) return values;
		const inside = distanceBands({
			bounds,
			rays: center.rays,
			grid,
			spacing,
			levels: 1,
		});
		const projected = sample({
			grid: fixed,
			values: positions,
			points: grid.xy,
			linear: true,
		});
		for (let i = 0; i < values.length; i++) {
			if (inside[i >> 1] === -1)
				values[i] += (projected[i] - values[i]) * blend;
		}
		return values;
	}
	return { apply, reset, lose };
}
