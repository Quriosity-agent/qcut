import type { FacePropSample } from "./face-prop-transform.js";
import type { WarpTemplate } from "./warp-asset.js";
import { backgroundWarp } from "./warp-background.js";
import { deform, gridPoints } from "./warp-map.js";
import { pushContour, warpSupport } from "./warp-support.js";

const f = Math.fround;
const GRID_WIDTH = 81;
export const MESH_WIDTH = GRID_WIDTH + 2;

export function warpAxis({
	lo,
	hi,
	length,
	outer = 10,
	inner = 60,
}: {
	lo: number;
	hi: number;
	length: number;
	outer?: number;
	inner?: number;
}) {
	const before = lo > 0 ? outer : 0,
		after = hi < length ? outer : 0;
	const result = new Float32Array(before + inner + after + 1);
	for (let i = 0; i < before; i++) result[i] = (lo * i) / outer;
	for (let i = 0; i <= inner; i++)
		result[before + i] = lo + ((hi - lo) * i) / inner;
	for (let i = 1; i <= after; i++)
		result[before + inner + i] = hi + ((length - hi) * i) / outer;
	return result;
}

// The copies at the image boundary close gaps when a displaced edge moves inward.
export function warpSurface() {
	const side = MESH_WIDTH;
	const indices = new Uint16Array(6 * (side - 1) ** 2);
	let offset = 0;
	for (let y = 0; y < side - 1; y++) {
		for (let x = 0; x < side - 1; x++) {
			const i = y * side + x;
			indices[offset++] = i;
			indices[offset++] = i + side + 1;
			indices[offset++] = i + side;
			indices[offset++] = i;
			indices[offset++] = i + 1;
			indices[offset++] = i + side + 1;
		}
	}
	return {
		points: Buffer.alloc(side * side * 16),
		indices: Buffer.from(indices.buffer),
	};
}

function smooth({
	values,
	columns,
}: {
	values: Float32Array;
	columns: number;
}) {
	const out = values.slice();
	const n = columns,
		rows = values.length / (n * 2);
	for (let row = 0; row < rows; row++) {
		const top = Math.max(0, row - 1),
			bottom = Math.min(rows - 1, row + 1);
		for (let col = 0; col < n; col++) {
			const left = Math.max(0, col - 1),
				right = Math.min(n - 1, col + 1);
			const k = 2 * (row * n + col);
			for (let axis = 0; axis < 2; axis++) {
				const x0 = axis === 0 && (col === 0 || col === n - 1) ? col : left;
				const x1 = axis === 0 && (col === 0 || col === n - 1) ? col : right;
				const y0 = axis === 1 && (row === 0 || row === rows - 1) ? row : top;
				const y1 = axis === 1 && (row === 0 || row === rows - 1) ? row : bottom;
				let total = 3 * values[k + axis];
				for (let y = y0; y <= y1; y++) {
					const start = y * n;
					for (let x = x0; x <= x1; x++)
						total += values[2 * (start + x) + axis];
				}
				out[k + axis] = total / (3 + (y1 - y0 + 1) * (x1 - x0 + 1));
			}
		}
	}
	return out;
}
interface Dimensions {
	width: number;
	height: number;
}
export function packWarp({
	width,
	height,
	xy,
	uv,
	columns,
}: Dimensions & { xy: Float32Array; uv: Float32Array; columns: number }) {
	const n = columns,
		rows = xy.length / (columns * 2),
		m = MESH_WIDTH;
	const texture = new Float32Array(m * m * 4);
	let index = 0;
	for (let j = 0; j < m; j++) {
		const row = Math.max(0, Math.min(rows - 1, j - 1));
		for (let i = 0; i < m; i++) {
			const col = Math.max(0, Math.min(n - 1, i - 1));
			const k = (row * n + col) * 2;
			texture[index++] =
				i === 0 ? -1 : i >= n + 1 ? 1 : (xy[k] * 2) / width - 1;
			texture[index++] =
				j === 0 ? 1 : j >= rows + 1 ? -1 : 1 - (xy[k + 1] * 2) / height;
			texture[index++] = uv[k] / width;
			texture[index++] = 1 - uv[k + 1] / height;
		}
	}
	return Buffer.from(texture.buffer);
}

export function acceptsWarpPose({
	sample,
	compact = false,
}: {
	sample: FacePropSample | null | undefined;
	compact?: boolean;
}) {
	return !!sample && Math.abs(sample.yaw ?? 0) <= (compact ? 2 : 1);
}
export function createWarpMesh({
	width,
	height,
	template,
	compact = false,
	stabilized = true,
}: Dimensions & {
	template: WarpTemplate;
	compact?: boolean;
	stabilized?: boolean;
}) {
	// The 48-segment layout does not run the 75-point background history or the loss ramp.
	const outer = compact ? 8 : 10,
		inner = compact ? 48 : 60;

	const background =
		compact || !stabilized ? undefined : backgroundWarp({ width, height });
	let previous: Buffer | undefined;
	let missing = 0;
	function release() {
		if (!background) return null;
		background.lose();
		if (!previous || missing >= 4) {
			previous = undefined;
			return null;
		}
		const data = previous;
		const factor = 1 - missing / 4;
		missing++;
		if (factor === 1) return data;
		const verts = new Float32Array(
			data.buffer,
			data.byteOffset,
			data.byteLength / 4
		).slice();
		for (let k = 0; k < verts.length; k += 4) {
			const x = verts[k + 2] * 2 - 1,
				y = verts[k + 3] * 2 - 1;
			verts[k] = x + (verts[k] - x) * factor;
			verts[k + 1] = y + (verts[k + 1] - y) * factor;
		}
		return Buffer.from(verts.buffer);
	}
	function next({
		sample,
		strength,
	}: {
		sample: FacePropSample | null;
		strength: number;
	}) {
		if (!Number.isFinite(strength) || strength < 0 || strength > 1)
			throw new RangeError("Invalid face warp intensity.");
		if (width < 2 || height < 2 || strength === 0) {
			previous = undefined;
			background?.reset();
			return null;
		}
		if (!sample || !acceptsWarpPose({ sample, compact })) return release();
		const face = warpSupport({ sample, width, height });
		if (!face) {
			return release();
		}
		const { ref: support, left, right, top, bottom } = face;
		const x = warpAxis({ outer, inner, lo: left, hi: right, length: width }),
			y = warpAxis({ outer, inner, lo: top, hi: bottom, length: height });
		const grid = gridPoints({ x, y });
		const step = f(Math.max(right - left, bottom - top) / inner);
		pushContour({ ref: support, magnitude: f(step * 1.2) });
		const options = { support, width, height, strength, template };
		const features = deform({
			...options,
			input: grid.xy,
			field: template.organ,
		});
		const values = deform({
			...options,
			input: features,
			field: template.boundary,
		});
		const result =
			background?.apply({ grid, support, values, trackId: sample.trackId }) ??
			values;
		const columns = x.length;
		missing = 0;
		previous = packWarp({
			width,
			height,
			columns,
			xy: smooth({ values: result, columns }),
			uv: smooth({ values: grid.xy, columns }),
		});
		return previous;
	}
	return {
		next,
		fading: () => !!background && Boolean(previous) && missing < 4,
	};
}
