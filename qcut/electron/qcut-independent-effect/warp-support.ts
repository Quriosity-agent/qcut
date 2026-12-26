import type { FacePropSample } from "./face-prop-transform.js";

type Point = { x: number; y: number };
const f = Math.fround;
const left = [0, 1, 2, 3],
	right = [32, 31, 30, 29],
	eyes = [57, 55, 78, 43, 79, 58, 62];
const centerIndices = [45, 46, 47, 48, 49, 50, 51, 80, 81, 82, 83];

function fitSegment({
	points,
	indices,
}: {
	points: Point[];
	indices: number[];
}) {
	let x = 0,
		y = 0,
		xx = 0,
		yy = 0,
		xy = 0;
	for (const i of indices) {
		const a = Math.trunc(points[i].x),
			b = Math.trunc(points[i].y);
		x += a;
		y += b;
		xx += a * a;
		yy += b * b;
		xy += a * b;
	}
	const n = indices.length;
	const angle =
		0.5 * f(Math.atan2(2 * (xy * n - x * y), (xx - yy) * n - x * x + y * y));
	const cosine = f(Math.cos(angle));
	const slope = f(
		f(Math.sin(angle)) / (Math.abs(cosine) < 1e-6 ? 1e-6 : cosine)
	);
	return { slope, intercept: y / n - (x / n) * slope };
}

// The edge and eye fits are segments spanning the image. Both must intersect.
function pitchCorrection({
	points,
	width,
	pitch,
	yaw,
}: {
	points: Point[];
	width: number;
	pitch: number;
	yaw: number;
}) {
	if (pitch >= 0) return;
	const line = fitSegment({ points, indices: eyes });
	const intersections = [left, right].map((indices) => {
		const other = fitSegment({ points, indices });
		const x = (line.intercept - other.intercept) / (other.slope - line.slope);
		return { x, y: line.intercept + line.slope * x };
	});
	if (
		intersections.some(
			({ x, y }) => !Number.isFinite(y) || !(x >= 0 && x <= width)
		)
	)
		return;
	const ratio = Math.sqrt(-pitch) * (1 - Math.min(1, Math.abs(yaw) / 1.4));
	for (const [side, anchor] of intersections.entries()) {
		for (let i = 0; i < 5; i++) {
			const p = points[side === 0 ? i : 32 - i],
				w = ratio * (1 - i / 5);
			p.x = f(p.x + (anchor.x - p.x) * w);
			p.y = f(p.y + (anchor.y - p.y) * w);
		}
	}
}
function yawCorrection({
	points,
	width,
	height,
	yaw,
}: {
	points: Point[];
	width: number;
	height: number;
	yaw: number;
}) {
	if (yaw === 0) return;
	for (const p of points) {
		p.x = f(p.x / width);
		p.y = f((height - p.y) / height);
	}
	// biome-ignore lint/suspicious/noApproximativeNumericConstant: the contour solver uses this rounded angle scale.
	const angle = f(f(Math.abs(yaw) * f(3.1415)) / 180);
	const gain = 0.25 * Math.min(10, 1 / (Math.cos(angle) + 0.001));
	const x = f((points[77].x - points[74].x) * gain);
	const y = f((points[77].y - points[74].y) * gain);
	const nose = points[45];
	const a = Math.hypot(nose.x - points[28].x, nose.y - points[28].y);
	const b = Math.hypot(nose.x - points[4].x, nose.y - points[4].y);
	const w = 6 * Math.abs((a - b) * yaw);
	const sign = yaw > 0 ? 1 : -1;
	const dx = w * (sign * x * 0.534452 + y * 0.294038);
	const dy = w * (sign * y * 0.534452 - x * 0.294038);
	const chin = points[16],
		shift = Math.sin(angle) * 0.023;
	for (let i = 0; i < 33; i++) {
		if ((16 - i) * sign > 0) {
			points[i].x = f(points[i].x - dx);
			points[i].y = f(points[i].y - dy);
		}
		// One float32 chin adjustment per contour sample, including the opposite side.
		chin.x = f(chin.x - y * shift);
		chin.y = f(chin.y + x * shift);
	}
	for (const p of points) {
		p.x = f(p.x * width);
		p.y = f(height - f(p.y * height));
	}
}

function extrapolate({ a, b, t }: { a: Point; b: Point; t: number }) {
	return { x: f(a.x + (b.x - a.x) * t), y: f(a.y + (b.y - a.y) * t) };
}
function midpoint({ a, b }: { a: Point; b: Point }) {
	return { x: f((a.x + b.x) / 2), y: f((a.y + b.y) / 2) };
}
function extend({ points, yaw }: { points: Point[]; yaw: number }) {
	const center = { x: 0, y: 0 };
	for (const i of centerIndices) {
		center.x = f(center.x + points[i].x);
		center.y = f(center.y + points[i].y);
	}
	center.x = f(center.x / 11);
	center.y = f(center.y / 11);
	function extendPair({
		from,
		to,
		t,
	}: {
		from: number;
		to: number;
		t: number;
	}) {
		points.push(extrapolate({ a: points[from], b: points[to], t }));
	}
	for (const i of [66, 69])
		points.push(extrapolate({ a: center, b: points[i], t: 2 }));
	for (const [i, j, t] of [
		[37, 38, 2.1],
		[0, 106, 1.1],
		[32, 107, 1.1],
	]) {
		const b = midpoint({ a: points[i], b: points[j] });
		points.push(extrapolate({ a: center, b, t }));
	}
	const avg = { x: 0, y: 0 };
	for (let i = 0; i < 33; i++) {
		avg.x += points[i].x;
		avg.y += points[i].y;
	}
	avg.x /= 33;
	avg.y /= 33;
	const pivot = extrapolate({
		a: points[43],
		b: avg,
		t: 0.5 * Math.min(1, Math.abs(yaw) / 1.4),
	});
	let radius = 0;
	for (let i = 0; i < 33; i++)
		radius = Math.max(
			radius,
			Math.hypot(points[i].x - pivot.x, points[i].y - pivot.y)
		);
	if (radius < 1e-4) return false;
	for (let j = 0; j < 38; j++) {
		const p = points[j < 33 ? j : j + 73];
		const dist = Math.hypot(pivot.x - p.x, pivot.y - p.y);
		if (dist < 1e-6) return false;
		points.push(extrapolate({ a: pivot, b: p, t: 1 + (2 * radius) / dist }));
	}
	function quarters({ from, to }: { from: number; to: number }) {
		for (const t of [0.25, 0.5, 0.75]) extendPair({ from, to, t });
	}
	for (const [from, to] of [
		[0, 109],
		[32, 110],
		[111, 147],
		[143, 148],
	])
		quarters({ from, to });
	extendPair({ from: 104, to: 52, t: 2 });
	extendPair({ from: 105, to: 61, t: 2 });
	for (let i = 0; i < 8; i++)
		extendPair({
			from: 64 + i,
			to: 34 + i,
			t: i === 0 ? 1.6 : i === 7 ? 1.75 : 2,
		});
	for (const [from, to] of [
		[86, 95],
		[86, 94],
		[87, 93],
		[88, 92],
		[88, 91],
	])
		extendPair({ from, to, t: 1.75 });
	for (const [i, j, k] of [
		[84, 97, 103],
		[90, 99, 101],
	]) {
		const a = midpoint({ a: points[j], b: points[k] });
		points.push(extrapolate({ a, b: points[i], t: 1.8 }));
	}
	for (const [from, to] of [
		[84, 161],
		[90, 162],
	]) {
		for (const t of [1 / 3, 2 / 3]) extendPair({ from, to, t });
	}
	for (const [from, to] of [
		[110, 107],
		[107, 108],
		[108, 106],
		[106, 109],
	])
		quarters({ from, to });
	const bridge = { x: 0, y: 0 };
	for (const i of centerIndices) {
		if (i === 46) continue;
		bridge.x += points[i].x * 0.1;
		bridge.y += points[i].y * 0.1;
	}
	points[46] = extrapolate({ a: points[46], b: bridge, t: Math.abs(yaw) });
	return true;
}

interface Input {
	sample: FacePropSample;
	width: number;
	height: number;
}
export function warpSupport({ sample, width, height }: Input) {
	const { yaw = 0, pitch = 0 } = sample;
	if (
		sample.points.length !== 106 ||
		![yaw, pitch].every((v) => Math.abs(v) <= Math.PI) ||
		sample.points.some(
			(p) => !(Math.abs(p.x) <= 32768 && Math.abs(p.y) <= 32768)
		)
	)
		return null;
	const points = sample.points.map(({ x, y }) => ({ x: f(x), y: f(y) }));
	pitchCorrection({ points, width, pitch, yaw });
	yawCorrection({ points, width, height, yaw });
	if (!extend({ points, yaw })) return null;
	let left = Infinity,
		top = Infinity,
		right = -Infinity,
		bottom = -Infinity;
	for (let i = 0; i < 111; i++) {
		left = Math.min(left, points[i].x);
		top = Math.min(top, points[i].y);
		right = Math.max(right, points[i].x);
		bottom = Math.max(bottom, points[i].y);
	}
	const dx = (right - left) * 0.15,
		dy = (bottom - top) * 0.15;
	left = f(Math.max(0, left - dx));
	right = f(Math.min(width, right + dx));
	top = f(Math.max(0, top - dy));
	bottom = f(Math.min(height, bottom + dy));
	if (right - left < 1e-4 || bottom - top < 1e-4) return null;
	const ref = new Float32Array(points.length * 2);
	for (const [i, p] of points.entries()) {
		ref[i * 2] = p.x;
		ref[i * 2 + 1] = p.y;
	}
	return { ref, left, top, right, bottom };
}
export function pushContour({
	ref,
	magnitude,
}: {
	ref: Float32Array;
	magnitude: number;
}) {
	const cx = (ref[86] + ref[88] + ref[90]) / 3,
		cy = (ref[87] + ref[89] + ref[91]) / 3;
	for (let i = 0; i <= 32; i++) {
		const x = ref[i * 2] - cx,
			y = ref[i * 2 + 1] - cy;
		const w =
			(magnitude * Math.min(i, 32 - i)) /
			(16 * Math.max(Math.hypot(x, y), 1e-6));
		ref[i * 2] += x * w;
		ref[i * 2 + 1] += y * w;
	}
}
