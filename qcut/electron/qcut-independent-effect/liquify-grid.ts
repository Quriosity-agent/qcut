import type { FacePropSample } from "./face-prop-transform.js";
import { faceVertices, interiorVertices } from "./liquify-assets.js";
const f = Math.fround;
const eyeAndBrowLoops = [
	[52, 53, 72, 54, 55, 56, 73, 57, 52],
	[58, 59, 75, 60, 61, 62, 76, 63, 58],
	[33, 34, 35, 36, 37, 67, 66, 65, 64, 33],
	[38, 39, 40, 41, 42, 71, 70, 69, 68, 38],
];
const crown = [66, 69, 43, 64, 71];
const heights = [1.8, 1.8, 2.9, 1.4, 1.4];
const outerSteps = Array.from(
	{ length: 7 },
	(_, index) => ((index + 1) / 8) ** 1.35
);

interface GridInput {
	sample: FacePropSample;
	width: number;
	height: number;
}
export function controlPoints({ sample, width, height }: GridInput) {
	if (
		sample.points.length !== 106 ||
		!Number.isFinite(sample.yaw) ||
		!(width > 0 && height > 0)
	)
		throw new Error("Invalid liquify face.");
	const anchors = new Float32Array(212);
	for (const [index, { x, y }] of sample.points.entries()) {
		anchors[index * 2] = f(x / width);
		anchors[index * 2 + 1] = f(1 - f(y / height));
	}
	if (!anchors.every(Number.isFinite))
		throw new Error("Non-finite liquify coordinates.");
	return anchors;
}
function profileContour({
	points,
	yaw,
}: {
	points: Float32Array;
	yaw: number;
}) {
	for (const axis of [0, 1]) {
		let sum = 0;
		for (const index of [45, 49, 80, 81, 82, 83])
			sum = f(sum + points[index * 2 + axis]);
		points[92 + axis] = sum / 6;
	}
	const scale = f(1 / Math.max(0.1, f(f(Math.cos(yaw)) + f(0.001))));
	const x = f(f(points[154] - points[148]) * 0.25 * scale);
	const y = f(f(points[155] - points[149]) * 0.25 * scale);
	const side = ({ index }: { index: number }) =>
		f(
			Math.hypot(
				f(points[90] - points[index * 2]),
				f(points[91] - points[index * 2 + 1])
			)
		);
	const left = side({ index: 4 }),
		right = side({ index: 28 });
	const offsetLeft = f(f(f(right * f(0.4)) - left) * 5);
	const offsetRight = f(f(f(left * f(0.4)) - right) * 5);
	const along = f(0.534452),
		across = f(0.294038);
	if (offsetLeft > 0 || offsetRight > 0) {
		const direction = offsetLeft > 0 ? 1 : -1;
		const offset = Math.max(offsetLeft, offsetRight);
		const dx = f(f(direction * f(x * along) - f(y * across)) * offset);
		const dy = f(f(direction * f(y * along) + f(x * across)) * offset);
		const start = direction === 1 ? 0 : 17;
		for (let i = start; i < start + 16; i++) {
			points[i * 2] -= dx;
			points[i * 2 + 1] -= dy;
		}
	}
	const shift = f(f(Math.sin(Math.abs(yaw))) * f(0.023));
	// The chin accumulates one rounded increment per contour point.
	for (let i = 0; i < 33; i++) {
		points[32] += f(y * shift);
		points[33] -= f(x * shift);
	}
}

function interior({
	points,
	triples,
}: {
	points: Float32Array;
	triples: Uint16Array;
}) {
	for (const axis of [0, 1]) {
		for (let i = 0; i < 32; i++) {
			const start = points[i * 2 + axis],
				span = f(points[(i + 1) * 2 + axis] - start);
			points[208 + i * 4 + axis] = start + f(span / 3);
			points[210 + i * 4 + axis] = start + f((span * 2) / 3);
		}
		const at = ({ id }: { id: number }) => points[id * 2 + axis];
		points[336 + axis] =
			f(f(at({ id: 4 }) + at({ id: 57 })) + at({ id: 82 })) / 3;
		points[338 + axis] =
			f(f(at({ id: 28 }) + at({ id: 62 })) + at({ id: 83 })) / 3;
		const center = points[92 + axis];
		for (const [index, id] of crown.entries())
			points[(170 + index) * 2 + axis] =
				center + f(f(at({ id }) - center) * f(heights[index]));
		let next = 175;
		for (const loop of eyeAndBrowLoops) {
			for (let i = 1; i < loop.length; i++) {
				points[2 * next + axis] =
					(at({ id: loop[i - 1] }) + at({ id: loop[i] })) * 0.5;
				next++;
			}
		}
		for (let j = 0; j < triples.length; j += 3) {
			const a = points[triples[j] * 2 + axis];
			const b = points[triples[j + 1] * 2 + axis];
			const c = points[triples[j + 2] * 2 + axis];
			points[next * 2 + axis] = f(f(a + b) + c) / 3;
			next++;
		}
	}
}

function expandBoundary({ points }: { points: Float32Array }) {
	const faceRadius = f(
		Math.hypot(f(points[154] - points[148]), f(points[155] - points[149])) * 3.5
	);
	let next = interiorVertices;
	for (let ring = 0; ring < 8; ring++) {
		const radius =
			ring === 7 ? f(Math.SQRT2) : f(faceRadius * outerSteps[ring]);
		for (let j = 0; j < 102; j++) {
			const index = j < 33 ? j : j < 97 ? j + 71 : j + 73;
			const x = points[2 * index],
				y = points[2 * index + 1];
			const dx = f(x - points[92]),
				dy = f(y - points[93]);
			const distance = f(Math.hypot(dx, dy));
			if (!distance) throw new Error("Degenerate liquify boundary.");
			points[next * 2] = x + f(f(dx * radius) / distance);
			points[next * 2 + 1] = y + f(f(dy * radius) / distance);
			next++;
		}
	}
}
export function liquifyPoints({
	anchors,
	yaw,
	triples,
}: {
	anchors: Float32Array;
	yaw: number;
	triples: Uint16Array;
}) {
	const points = new Float32Array(faceVertices * 2);
	points.set(anchors);
	profileContour({ points, yaw });
	interior({ points, triples });
	expandBoundary({ points });
	return points;
}
