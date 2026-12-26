import type { WarpField, WarpTemplate } from "./warp-asset.js";

const f = Math.fround;
export interface WarpGrid {
	x: Float32Array;
	y: Float32Array;
	xy: Float32Array;
}
export function gridPoints({
	x,
	y,
}: {
	x: Float32Array;
	y: Float32Array;
}): WarpGrid {
	const xy = new Float32Array(x.length * y.length * 2);
	let i = 0;
	for (const row of y) {
		for (const col of x) {
			xy[i++] = col;
			xy[i++] = row;
		}
	}
	return { x, y, xy };
}
export function interval({
	axis,
	value,
}: {
	axis: Float32Array;
	value: number;
}) {
	let lo = 0,
		hi = axis.length - 1;
	while (hi - lo > 1) {
		const k = (lo + hi) >>> 1;
		if (axis[k] > value) hi = k;
		else lo = k;
	}
	return lo;
}
interface Triangles {
	source: Float32Array;
	target: Float32Array;
	triangles: Uint16Array;
}
function transforms({ source, target, triangles }: Triangles) {
	const maps = new Float32Array(triangles.length * 2);
	for (let t = 0; t < triangles.length; t += 3) {
		const a = 2 * triangles[t],
			b = 2 * triangles[t + 1],
			c = 2 * triangles[t + 2];
		const dx = f(source[a] - source[b]),
			dy = f(source[a + 1] - source[b + 1]);
		const sx = f(source[c] - source[b]),
			sy = f(source[c + 1] - source[b + 1]);
		const determinant = f(f(dx * sy) - f(dy * sx));
		if (Math.abs(determinant) < 1e-6) continue;
		for (let i = 0; i < 2; i++) {
			const u = f(target[a + i] - target[b + i]),
				v = f(target[c + i] - target[b + i]);
			const x = f(f(f(sy * u) - f(dy * v)) / determinant);
			const y = f(f(f(dx * v) - f(sx * u)) / determinant);
			const index = t * 2 + i * 3;
			maps[index] = x;
			maps[index + 1] = y;
			maps[index + 2] = f(
				target[a + i] - f(f(x * source[a]) + f(y * source[a + 1]))
			);
		}
	}
	return maps;
}

interface Projection extends Triangles {
	points: Float32Array;
	width: number;
	height: number;
	canonical?: boolean;
	active?: Uint8Array;
}
const bins = 40;
function bucket({ v, extent }: { v: number; extent: number }) {
	return Math.min(bins - 1, Math.max(0, Math.floor((v * bins) / extent)));
}

// Organ warping changes both coordinates. A row in the original lattice can
// cross multiple triangle scanlines by the time the contour pass reads it.
export function projectTriangles({
	points,
	source,
	target,
	triangles,
	width,
	height,
	canonical = false,
	active,
}: Projection) {
	const maps = transforms({ source, target, triangles });
	const heads = new Int32Array(bins * bins).fill(-1);
	const links = new Int32Array(points.length / 2);
	const hits = new Uint8Array(points.length / 2);
	const xy = points.slice();
	for (let i = 0; i < hits.length; i++) {
		if (active && !active[i]) continue;
		const x = points[2 * i],
			y = points[2 * i + 1];
		if (
			canonical &&
			(x <= -1.5 || x >= width - 0.5 || y <= -1.5 || y >= height - 0.5)
		)
			continue;
		const cell =
			bucket({ v: y, extent: height }) * bins + bucket({ v: x, extent: width });
		links[i] = heads[cell];
		heads[cell] = i;
	}
	for (let t = 0; t < triangles.length; t += 3) {
		const j = t * 2;
		if (
			maps[j] === 0 &&
			maps[j + 1] === 0 &&
			maps[j + 3] === 0 &&
			maps[j + 4] === 0
		)
			continue;
		const a = triangles[t] * 2,
			b = triangles[t + 1] * 2,
			c = triangles[t + 2] * 2;
		const x0 = source[a],
			x1 = source[b],
			x2 = source[c];
		const y0 = source[a + 1],
			y1 = source[b + 1],
			y2 = source[c + 1];
		const minY = Math.min(y0, y1, y2),
			maxY = Math.max(y0, y1, y2);
		const minX = Math.min(x0, x1, x2),
			maxX = Math.max(x0, x1, x2);
		const pad = canonical ? 1.5 : 0.21;
		const left = bucket({ v: minX - pad, extent: width }),
			right = bucket({ v: maxX + pad, extent: width });
		const bottom = bucket({ v: maxY + pad, extent: height });
		for (
			let row = bucket({ v: minY - pad, extent: height });
			row <= bottom;
			row++
		) {
			for (let cell = row * bins + left; cell <= row * bins + right; cell++) {
				for (let i = heads[cell]; i !== -1; i = links[i]) {
					const px = points[i * 2],
						py = points[i * 2 + 1];
					const y = canonical ? Math.trunc(py + 0.5) : py;
					if (y < minY || y > maxY || px < minX - pad || px > maxX + pad)
						continue;
					let lo = Infinity,
						hi = -Infinity,
						h = 0;
					for (let edge = 0; edge < 3; edge++) {
						const start = edge === 1 ? b : a,
							end = edge === 0 ? b : c;
						const yA = source[start + 1],
							yB = source[end + 1];
						if ((yA - y) * (yB - y) > 0 || Math.abs(yB - yA) < 1e-6) continue;
						const x = f(
							source[start] +
								f(f(source[end] - source[start]) * f(f(y - yA) / f(yB - yA)))
						);
						lo = Math.min(x, lo);
						hi = Math.max(x, hi);
						h++;
					}
					if (h < 2) continue;
					if (canonical) {
						const x = Math.trunc(px + 0.5);
						if (x < Math.trunc(lo + 0.5) || x > Math.trunc(hi)) continue;
					} else if (px <= f(lo - 0.2) || px > f(hi + 0.2)) continue;
					xy[2 * i] = f(f(px * maps[j]) + f(py * maps[j + 1])) + maps[j + 2];
					xy[2 * i + 1] =
						f(f(px * maps[j + 3]) + f(py * maps[j + 4])) + maps[j + 5];
					hits[i] = 1;
				}
			}
		}
	}
	return { xy, hits };
}

interface Warp {
	template: WarpTemplate;
	field: WarpField;
	support: Float32Array;
	input: Float32Array;
	strength: number;
	width: number;
	height: number;
}
export function deform({
	template,
	field,
	support,
	input,
	strength,
	width,
	height,
}: Warp) {
	if (strength === 0) return input;
	const { x, y, reference } = template;
	const { triangles, offsets, cells } = field;
	const { xy, hits } = projectTriangles({
		source: support,
		target: reference,
		triangles,
		points: input,
		width,
		height,
	});
	for (let i = 0; i < hits.length; i++) {
		if (!hits[i]) continue;
		const px = xy[i * 2],
			py = xy[i * 2 + 1];
		const u = interval({ axis: x, value: px }),
			v = interval({ axis: y, value: py });
		const j = v * x.length + u;
		if (!cells[j]) {
			hits[i] = 0;
			continue;
		}
		const tx = f((px - x[u]) / (x[u + 1] - x[u])),
			ty = f((py - y[v]) / (y[v + 1] - y[v]));
		for (let k = 0; k < 2; k++) {
			const tl = offsets[j * 2 + k],
				tr = offsets[j * 2 + k + 2];
			const bl = offsets[(j + x.length) * 2 + k],
				br = offsets[(j + x.length) * 2 + k + 2];
			const top = tl + (tr - tl) * tx,
				bottom = bl + (br - bl) * tx;
			xy[i * 2 + k] += (top + (bottom - top) * ty) * strength;
		}
	}
	const warped = projectTriangles({
		source: reference,
		target: support,
		triangles,
		points: xy,
		width: 1280,
		height: 1280,
		active: hits,
		canonical: true,
	});
	const output = input.slice();
	for (let i = 0; i < hits.length; i++) {
		if (!warped.hits[i]) continue;
		output[i * 2] = warped.xy[i * 2];
		output[i * 2 + 1] = warped.xy[i * 2 + 1];
	}
	return output;
}
