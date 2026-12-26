import { describe, expect, it } from "vitest";
import {
	warpSupport,
	pushContour,
} from "../qcut-independent-effect/warp-support.js";

const size = { width: 300, height: 240 };
function landmarks() {
	const points = Array.from({ length: 106 }, () => ({ x: 150, y: 120 }));
	for (let i = 0; i <= 32; i++)
		points[i] = { x: 70 + 5 * i, y: 100 + 5 * Math.min(i, 32 - i) };
	for (const [i, j] of [57, 55, 78, 43, 79, 58, 62].entries())
		points[j] = { x: 120 + 10 * i, y: 90 };
	points[66] = { x: 125, y: 83 };
	points[69] = { x: 175, y: 83 };
	points[37] = { x: 140, y: 80 };
	points[38] = { x: 160, y: 80 };
	points[74] = { x: 135, y: 95 };
	points[77] = { x: 165, y: 95 };
	return points;
}

describe("face warp support geometry", () => {
	it("expands 106 landmarks into 194 controls without modifying the tracking sample", () => {
		const points = landmarks();
		const face = warpSupport({ ...size, sample: { points } });
		expect(face?.ref).toHaveLength(388);
		expect(face?.ref.every(Number.isFinite)).toBe(true);
		expect(face?.left).toBeCloseTo(46);
		expect(face?.right).toBeCloseTo(254);
		expect(face?.ref[2 * 108 + 1]).toBeCloseTo(36);
		expect(face?.ref[2 * 149]).toBeCloseTo(
			70 * 0.75 + 0.25 * (150 + (85 - 150) * 1.1)
		);
		expect(points).toEqual(landmarks());
	});

	it("fits both temples to the eye line on downward pitch only", () => {
		const points = landmarks();
		const sample = { points, pitch: -0.25 };
		const r = warpSupport({ ...size, sample })?.ref;
		expect(r?.[0]).toBeCloseTo(65);
		expect(r?.[1]).toBeCloseTo(95);
		expect(r?.[64]).toBeCloseTo(235);
		expect(r?.[65]).toBeCloseTo(95);
		expect(r?.[10]).toEqual(points[5].x);
		expect(
			warpSupport({ ...size, sample: { points, pitch: 0.25 } })?.ref[0]
		).toBe(70);
		expect(points).toEqual(landmarks());
	});

	it("moves the chin once per contour point on yaw while keeping finite clipped bounds", () => {
		const points = landmarks().map(({ x, y }) => ({ x: x + 84, y: y + 56 }));
		const r = warpSupport({ ...size, sample: { points, yaw: 0.6 } });
		expect(r?.right).toBe(size.width);
		expect(r?.bottom).toBe(size.height);
		expect(r?.ref[33]).toBeLessThan(236);
		expect(r?.ref.every(Number.isFinite)).toBe(true);
	});

	it.each([
		-6, 6,
	])("tapers the %i pixel push from the chin to zero at both temples", (magnitude) => {
		const ref = warpSupport({ ...size, sample: { points: landmarks() } })?.ref;
		if (!ref) throw new Error("Missing contour");
		const original = ref.slice();
		pushContour({ ref, magnitude });
		expect(ref[0]).toBe(original[0]);
		expect(ref[33] - original[33]).toBeCloseTo(magnitude);
		expect(
			Math.hypot(ref[16] - original[16], ref[17] - original[17])
		).toBeCloseTo(Math.abs(magnitude) / 2);
		expect(ref.slice(64)).toEqual(original.slice(64));
	});

	it("rejects partial, nonfinite, collapsed or completely off-screen faces", () => {
		const points = landmarks();
		for (const sample of [
			{ points: points.slice(1) },
			{ points, yaw: NaN },
			{ points, pitch: Infinity },
			{ points: [{ x: NaN, y: 0 }, ...points.slice(1)] },
			{ points: points.map(() => ({ x: 10, y: 20 })) },
			{ points: points.map(({ x, y }) => ({ x: x - 600, y })) },
		])
			expect(warpSupport({ ...size, sample })).toBeNull();
	});
});
