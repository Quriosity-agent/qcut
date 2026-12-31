import type { LegPoint, TrackedLeg } from "@qcut/editor-core";

function hasDetail({
	data,
	base,
	offsets,
}: {
	data: Uint8ClampedArray;
	base: number;
	offsets: number[];
}) {
	let min = 255;
	let max = 0;
	for (const offset of offsets) {
		const i = base + offset;
		const intensity = (data[i] + data[i + 1] + data[i + 2]) / 3;
		min = Math.min(min, intensity);
		max = Math.max(max, intensity);
		if (max - min >= 10) return true;
	}
	return false;
}

interface Patch {
	x: number;
	y: number;
	image: ImageData;
}

function createPointTracker({
	point,
	first,
	reachScale = 1.2,
}: {
	point: LegPoint;
	first: ImageData;
	reachScale?: number;
}) {
	const { width, height } = first;
	const radius = Math.max(
		4,
		Math.min(24, Math.round(point.radius * width * reachScale))
	);
	const step = Math.max(1, Math.round(radius / 6));
	const reach = Math.max(6, Math.ceil(Math.max(width, height) * 0.035));
	const offsets: number[] = [];
	for (let dy = -radius; dy <= radius; dy += step) {
		for (let dx = -radius; dx <= radius; dx += step) {
			offsets.push((dy * width + dx) * 4);
		}
	}
	const inside = ({ x, y }: { x: number; y: number }) =>
		x >= radius && y >= radius && x < width - radius && y < height - radius;
	let reference: Patch = {
		x: Math.round(point.x * width),
		y: Math.round(point.y * height),
		image: first,
	};
	let x = reference.x;
	let y = reference.y;
	let vx = 0;
	let vy = 0;
	let missed = 0;
	return ({ image }: { image: ImageData }) => {
		const px = Math.round(x + vx);
		const py = Math.round(y + vy);
		const previous = reference.image.data;
		const current = image.data;
		const base = 4 * (reference.y * width + reference.x);
		let score = Number.POSITIVE_INFINITY;
		let bestX = px;
		let bestY = py;
		const search = ({
			cx,
			cy,
			range,
			stride,
		}: {
			cx: number;
			cy: number;
			range: number;
			stride: number;
		}) => {
			if (!inside(reference)) return;
			for (let j = cy - range; j <= cy + range; j += stride) {
				for (let i = cx - range; i <= cx + range; i += stride) {
					if (!inside({ x: i, y: j })) continue;
					const start = 4 * (j * width + i);
					let total = 0;
					for (const offset of offsets) {
						const a = base + offset;
						const b = start + offset;
						const error =
							Math.abs(previous[a] - current[b]) +
							Math.abs(previous[a + 1] - current[b + 1]) +
							Math.abs(previous[a + 2] - current[b + 2]);
						total += Math.min(195, error);
					}
					// Discount lighting changes but reject a different colour crossing the joint.
					const dr = previous[base] - current[start];
					const dg = previous[base + 1] - current[start + 1];
					const db = previous[base + 2] - current[start + 2];
					const centerColorChange = Math.max(dr, dg, db) - Math.min(dr, dg, db);
					const error =
						total / (3 * offsets.length) +
						0.28 * Math.hypot(i - px, j - py) +
						0.3 * Math.max(0, centerColorChange - 55);
					if (error < score) {
						score = error;
						bestX = i;
						bestY = j;
					}
				}
			}
		};
		search({ cx: px, cy: py, range: reach + (reach % 2), stride: 2 });
		search({ cx: bestX, cy: bestY, range: 1, stride: 1 });
		// A flat frame can yield zero matching error at every candidate.
		const visible =
			Number.isFinite(score) &&
			hasDetail({ data: previous, base, offsets }) &&
			hasDetail({ data: current, base: 4 * (bestY * width + bestX), offsets });
		const quality = visible ? Math.min(1, Math.max(0, (30 - score) / 15)) : 0;
		if (quality > 0.1) {
			vx = 0.4 * vx + 0.6 * (bestX - x);
			vy = 0.4 * vy + 0.6 * (bestY - y);
			x = bestX;
			y = bestY;
			// Keep a clean template during slow overlaps. Large steps change the visible patch.
			if (quality > 0.7 || Math.hypot(vx, vy) > radius * 0.68)
				reference = { x, y, image };
			missed = 0;
		} else {
			// Search from the last visible template, never learn the occluder.
			missed++;
			vx *= 0.7;
			vy *= 0.7;
			if (missed <= 3) {
				x = px;
				y = py;
			}
		}
		return {
			point: { x: x / width, y: y / height, radius: point.radius },
			quality,
		};
	};
}

export function createLegPatchTracker({
	first,
	leg,
}: {
	first: ImageData;
	leg: TrackedLeg;
}) {
	const hip = createPointTracker({ point: leg.hip, first });
	const knee = createPointTracker({ point: leg.knee, first });
	// Include the shoe edge, which remains trackable when the ankle is textureless.
	const ankle = createPointTracker({
		point: leg.ankle,
		first,
		reachScale: 1.85,
	});
	const span = leg.ankle.y - leg.hip.y;
	const fraction = (leg.knee.y - leg.hip.y) / span;
	let previous = leg;
	return ({ image }: { image: ImageData }): TrackedLeg => {
		const upper = hip({ image });
		const middle = knee({ image });
		const lower = ankle({ image });
		const length = lower.point.y - upper.point.y;
		const scale = length / span;
		const expected = upper.point.y + length * fraction;
		const weight = 0.42 * middle.quality;
		const joint = {
			...middle.point,
			x:
				middle.quality > 0
					? middle.point.x
					: upper.point.x + fraction * (lower.point.x - upper.point.x),
			y: weight * middle.point.y + (1 - weight) * expected,
		};
		const maximumReach =
			Math.abs(leg.hip.x - leg.ankle.x) + (span * first.height) / first.width;
		const valid =
			Math.abs(upper.point.x - joint.x) < maximumReach &&
			Math.abs(lower.point.x - joint.x) < maximumReach &&
			scale > 0.4 &&
			scale < 1.8 &&
			upper.point.y < joint.y &&
			joint.y < lower.point.y;
		if (!valid) return { ...previous, confidence: 0 };
		const score = Math.min(
			upper.quality,
			lower.quality,
			0.4 + 0.6 * middle.quality
		);
		const confidence =
			score === 0
				? 0
				: 0.5 * previous.confidence + 0.5 * leg.confidence * score;
		previous = {
			hip: upper.point,
			knee: joint,
			ankle: lower.point,
			confidence,
		};
		return previous;
	};
}
