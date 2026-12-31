import type { StabilizedSourceTransform } from "@/lib/stabilization/stabilization-plan";
import { legWarpTransform } from "./tracked-leg-transform";
import type { TrackedLegFrame } from "@qcut/editor-core";
import slimField from "../../../../../research/independent-beauty/research/manual_body_slim_field.json" with {
	type: "json",
};

type Leg = NonNullable<TrackedLegFrame["left"]>;
type Point = Leg["hip"];

function unit({ value }: { value: number }) {
	return Math.max(0, Math.min(1, value));
}

function ease({ value }: { value: number }) {
	const t = unit({ value });
	return t * t * (3 - 2 * t);
}

function project({
	leg,
	width,
	height,
}: {
	leg?: Leg;
	width: number;
	height: number;
}): Leg | undefined {
	if (!leg || !(leg.confidence > 0) || !Number.isFinite(leg.confidence)) return;
	const { hip, knee, ankle } = leg;
	if (!(hip.y < knee.y && knee.y < ankle.y)) return;
	for (const { x, y, radius } of [hip, knee, ankle]) {
		if (![x, y, radius].every(Number.isFinite) || radius <= 0) return;
	}
	const point = ({ x, y, radius }: Point) => ({
		x: x * width,
		y: y * height,
		radius: radius * width,
	});
	return {
		hip: point(hip),
		knee: point(knee),
		ankle: point(ankle),
		confidence: Math.min(1, leg.confidence),
	};
}

function section({ leg, y }: { leg: Leg; y: number }) {
	const { hip, knee, ankle } = leg;
	const thigh = ease({ value: (y - hip.y) / (knee.y - hip.y) });
	const calf = unit({ value: (y - knee.y) / (ankle.y - knee.y) });
	return {
		center: hip.x + (knee.x - hip.x) * thigh + (ankle.x - knee.x) * calf,
		radius:
			hip.radius +
			(knee.radius - hip.radius) * thigh +
			(ankle.radius - knee.radius) * calf +
			knee.radius * 0.27 * Math.sin(Math.PI * calf),
	};
}

// Invert the stretch band with its lower handle fixed just above the ankle.
function rise({
	leg,
	x,
	y,
	lengthen,
	height,
}: {
	leg: Leg;
	x: number;
	y: number;
	lengthen: number;
	height: number;
}) {
	const { hip, ankle, confidence } = leg;
	const end = ankle.y - ankle.radius * 0.45;
	if (y >= end || y <= hip.y - hip.radius * 4.7 || end <= hip.y) return 0;
	const lift =
		Math.min((ankle.y - hip.y) * 0.099, hip.radius * 1.04, height * 0.03) *
		lengthen *
		confidence *
		ease({ value: (height + hip.radius * 0.6 - hip.y) / (hip.radius * 2.6) });
	const dy =
		lift *
		unit({ value: (end - y) / (end - hip.y + lift) }) *
		ease({ value: ((y - hip.y) / hip.radius + 4.7) / 3.4 });
	const { center, radius } = section({ leg, y: y + dy });
	return dy * ease({ value: (2.52 - Math.abs(x - center) / radius) / 1.31 });
}

// The manual slim table stores forward motion in fractions of the half-width.
// Recover the source point for this output sample by fixed-point iteration.
function inward({
	leg,
	x,
	y,
	slim,
}: {
	leg: Leg;
	x: number;
	y: number;
	slim: number;
}) {
	const { hip, ankle, confidence } = leg;
	if (y <= hip.y - 1.35 * hip.radius || y >= ankle.y - 0.25 * ankle.radius)
		return 0;
	const { center, radius } = section({ leg, y });
	const half = radius * 2.25;
	const u = Math.abs(x - center) / half;
	if (u >= 1) return 0;
	const amount =
		slim *
		confidence *
		ease({ value: ((y - hip.y) / hip.radius + 1.35) / 1.55 }) *
		ease({ value: ((ankle.y - y) / ankle.radius - 0.25) / 2.65 });
	const { step, inward: table } = slimField;
	const last = table.length - 1;
	const v = Math.min(
		last,
		(0.18 * Math.abs((2 * (y - hip.y)) / (ankle.y - hip.y) - 1)) / step
	);
	const row = Math.min(Math.floor(v), last - 1);
	const top = table[row];
	const bottom = table[row + 1];
	const fy = v - row;
	let z = u;
	for (let pass = 0; pass < 7; pass++) {
		const col = Math.min(last, z / step);
		const i = Math.min(Math.floor(col), last - 1);
		const fx = col - i;
		const a = top[i] + fx * (top[i + 1] - top[i]);
		const b = bottom[i] + fx * (bottom[i + 1] - bottom[i]);
		z = u + amount * (a + (b - a) * fy);
	}
	return Math.sign(x - center) * (z - u) * half;
}

interface Grid {
	originX: number;
	originY: number;
	step: number;
	cols: number;
	rows: number;
	dx: Float32Array;
	dy: Float32Array;
}

function createGrid({
	projection,
	legs,
	width,
	height,
}: {
	projection?: ReturnType<typeof legWarpTransform>;
	legs: Leg[];
	width: number;
	height: number;
}): Grid | undefined {
	const step = Math.max(1, Math.round(Math.min(width, height) / 216));
	const points = legs.flatMap(({ hip, knee, ankle }) => [hip, knee, ankle]);
	const margin = 3.3 * Math.max(...points.map(({ radius }) => radius));
	const sourceBounds = {
		left: Math.min(...points.map(({ x }) => x)) - margin,
		right: Math.max(...points.map(({ x }) => x)) + margin,
		top: Math.min(...legs.map(({ hip }) => hip.y - 4.7 * hip.radius)),
		bottom: Math.max(...legs.map(({ ankle }) => ankle.y)),
	};
	const bounds = projection?.outputBounds(sourceBounds) ?? sourceBounds;
	const padding = step * 2;
	const originX = Math.max(0, Math.floor(bounds.left) - padding);
	const originY = Math.max(0, Math.floor(bounds.top) - padding);
	const endX = Math.min(width - 1, Math.ceil(bounds.right) + padding);
	const endY = Math.min(
		height - 1,
		Math.ceil(bounds.bottom) + (projection ? padding : 0)
	);
	if (endX <= originX || endY <= originY) return;
	const cols = Math.ceil((endX - originX) / step) + 1;
	const rows = Math.ceil((endY - originY) / step) + 1;
	return {
		originX,
		originY,
		step,
		cols,
		rows,
		dx: new Float32Array(cols * rows),
		dy: new Float32Array(cols * rows),
	};
}

function smoothGrid({ grid }: { grid: Grid }) {
	const { dx, dy, cols, rows } = grid;
	const buffer = new Float32Array(cols * rows);
	for (const field of [dx, dy]) {
		for (let index = 0; index < field.length; index++) {
			if (index % cols === 0 || index % cols === cols - 1) continue;
			buffer[index] =
				(field[index - 1] + 2 * field[index] + field[index + 1]) * 0.25;
		}
		for (let index = cols; index < field.length - cols; index++) {
			field[index] =
				(buffer[index - cols] + 2 * buffer[index] + buffer[index + cols]) *
				0.25;
		}
	}
}

// With a bilinear inverse map the determinant is affine within a cell.
// Check all four corners so a sharp knee bend cannot fold the source over.
function limitFolds({ grid }: { grid: Grid }) {
	const { dx, dy, cols, rows, step } = grid;
	let scale = 1;
	const check = ({
		horizontal,
		vertical,
	}: {
		horizontal: number;
		vertical: number;
	}) => {
		const xx = (dx[horizontal + 1] - dx[horizontal]) / step;
		const yx = (dy[horizontal + 1] - dy[horizontal]) / step;
		const xy = (dx[vertical + cols] - dx[vertical]) / step;
		const yy = (dy[vertical + cols] - dy[vertical]) / step;
		const safe = ({ amount }: { amount: number }) =>
			1 + amount * xx > 0 &&
			1 + amount * yy > 0 &&
			1 + amount * (xx + yy + amount * (xx * yy - xy * yx)) >= 0.2;
		if (safe({ amount: scale })) return;
		let low = 0;
		let high = scale;
		for (let pass = 0; pass < 10; pass++) {
			const mid = (low + high) / 2;
			if (safe({ amount: mid })) low = mid;
			else high = mid;
		}
		scale = low;
	};
	for (let row = 0; row < rows - 1; row++) {
		for (let col = 0; col < cols - 1; col++) {
			const i = row * cols + col;
			check({ horizontal: i, vertical: i });
			check({ horizontal: i + cols, vertical: i });
			check({ horizontal: i, vertical: i + 1 });
			check({ horizontal: i + cols, vertical: i + 1 });
		}
	}
	if (scale === 1) return;
	for (let i = 0; i < dx.length; i++) {
		dx[i] *= scale;
		dy[i] *= scale;
	}
}

function resample({
	pixels,
	grid,
	source,
}: {
	pixels: ImageData;
	grid: Grid;
	source?: Uint8ClampedArray;
}) {
	const { data: output, width, height } = pixels;
	// Rotation can send a sample to an earlier row that was already written.
	const data =
		source && source.buffer !== output.buffer ? source : output.slice();
	const { originX, originY, step, cols, rows, dx, dy } = grid;
	const limitY = Math.min(height, originY + step * (rows - 1));
	const limitX = Math.min(width, originX + step * (cols - 1));
	for (let y = originY; y < limitY; y++) {
		const row = Math.floor((y - originY) / step);
		const v = (y - originY) / step - row;
		const offset = y * width * 4;
		for (let col = 0; col < cols - 1; col++) {
			const i = row * cols + col;
			const ax = dx[i] + (dx[i + cols] - dx[i]) * v;
			const ay = dy[i] + (dy[i + cols] - dy[i]) * v;
			const bx = dx[i + 1] + (dx[i + cols + 1] - dx[i + 1]) * v;
			const by = dy[i + 1] + (dy[i + cols + 1] - dy[i + 1]) * v;
			if (ax === 0 && ay === 0 && bx === 0 && by === 0) continue;
			const start = originX + step * col;
			const stop = Math.min(limitX, start + step);
			for (let x = start; x < stop; x++) {
				const t = (x - start) / step;
				const sx = Math.max(0, Math.min(width - 1, x + ax + (bx - ax) * t));
				const sy = Math.max(0, Math.min(height - 1, y + ay + (by - ay) * t));
				const x0 = Math.floor(sx);
				const y0 = Math.floor(sy);
				const fx = sx - x0;
				const fy = sy - y0;
				const a = (y0 * width + x0) * 4;
				const b = (Math.min(height - 1, y0 + 1) * width + x0) * 4;
				const right = x0 === width - 1 ? 0 : 4;
				const dst = offset + x * 4;
				const alphaTL = data[a + 3];
				const alphaTR = data[a + right + 3];
				const alphaBL = data[b + 3];
				const alphaBR = data[b + right + 3];
				if (alphaTL + alphaTR + alphaBL + alphaBR === 4 * 255) {
					for (let c = 0; c < 3; c++) {
						const upper =
							data[a + c] + (data[a + right + c] - data[a + c]) * fx;
						const lower =
							data[b + c] + (data[b + right + c] - data[b + c]) * fx;
						output[dst + c] = upper + (lower - upper) * fy;
					}
					output[dst + 3] = 255;
					continue;
				}
				// ImageData stores straight RGB. Weight colors by coverage before blending.
				const tl = alphaTL * (1 - fx) * (1 - fy);
				const tr = alphaTR * fx * (1 - fy);
				const bl = alphaBL * (1 - fx) * fy;
				const br = alphaBR * fx * fy;
				const alpha = tl + tr + bl + br;
				output[dst + 3] = alpha;
				if (output[dst + 3] === 0) {
					output.fill(0, dst, dst + 3);
					continue;
				}
				for (let c = 0; c < 3; c++) {
					output[dst + c] =
						(data[a + c] * tl +
							data[a + right + c] * tr +
							data[b + c] * bl +
							data[b + right + c] * br) /
						alpha;
				}
			}
		}
	}
}

export function warpTrackedLegs({
	pixels,
	source,
	transform,
	frame,
	slim,
	lengthen,
}: {
	pixels: ImageData;
	source?: Uint8ClampedArray;
	transform?: StabilizedSourceTransform;
	frame: TrackedLegFrame;
	slim: number;
	lengthen: number;
}): void {
	const { width, height } = pixels;
	if (
		!Number.isFinite(slim) ||
		!Number.isFinite(lengthen) ||
		(slim <= 0 && lengthen <= 0)
	)
		return;
	const legs = [frame.left, frame.right]
		.map((leg) => project({ leg, width, height }))
		.filter((leg): leg is Leg => Boolean(leg));
	if (!legs.length) return;
	const projection = transform
		? legWarpTransform({ transform, width, height })
		: undefined;
	const grid = createGrid({ legs, width, height, projection });
	if (!grid) return;
	const { originX, originY, step, cols, rows, dx, dy } = grid;
	const pull = unit({ value: slim / 100 }) * 0.5225;
	const lift = unit({ value: lengthen / 100 }) * 1.25;
	for (let row = 1; row < rows - 1; row++) {
		const gridY = originY + step * row + 0.5;
		for (let col = 1; col < cols - 1; col++) {
			const gridX = originX + step * col + 0.5;
			const point = projection?.sourcePoint({ x: gridX, y: gridY });
			const x = point?.x ?? gridX;
			const y = point?.y ?? gridY;
			const index = row * cols + col;
			// A hard cutoff at the crop boundary would engage the fold limiter
			// for the entire grid, weakening the other leg as it crosses the edge.
			const edge = ease({
				value: Math.min(x, width - x, gridX, width - gridX) / (width * 0.06),
			});
			let shift = 0;
			let horizontal = 0;
			if (lift) {
				for (const leg of legs) {
					shift = Math.max(shift, rise({ leg, x, y, lengthen: lift, height }));
				}
				shift *=
					edge *
					ease({
						value:
							Math.min(height - y, height - gridY) / (shift * 2.25 + 3 * step),
					});
			}
			// Coincident legs must not double the pull. Opposing sides cancel.
			if (pull) {
				let positive = 0;
				let negative = 0;
				for (const leg of legs) {
					const delta = inward({ leg, x, y: y + shift, slim: pull });
					positive = Math.max(positive, delta);
					negative = Math.min(negative, delta);
				}
				horizontal = (positive + negative) * edge;
			}
			const vector = projection?.outputVector({ x: horizontal, y: shift });
			dx[index] = vector?.x ?? horizontal;
			dy[index] = vector?.y ?? shift;
		}
	}
	smoothGrid({ grid });
	limitFolds({ grid });
	resample({ pixels, grid, source });
}
