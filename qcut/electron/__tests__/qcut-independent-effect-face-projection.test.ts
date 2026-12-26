import { describe, expect, it } from "vitest";
import { landmarkRectangle } from "../qcut-independent-effect/face-rectangle.js";
import {
	planetMotion,
	panoramaMotion,
} from "../qcut-independent-effect/face-projection.js";
import {
	silhouetteBounds,
	trackedSilhouette,
} from "../qcut-independent-effect/portrait-bounds.js";
const dimensions = { width: 128, height: 128 };
const sample = {
	points: [
		{ x: 16.9, y: 32.75 },
		{ x: 48.1, y: 96.25 },
	],
};
const mask = {
	width: 8,
	height: 4,
	bytes: new Uint8Array(32),
	orientation: "top-left" as const,
};

describe("face-driven projection controls", () => {
	it("truncates dimensions separately from the origin before flipping the detector rectangle", () => {
		expect(landmarkRectangle({ ...dimensions, compact: true, sample })).toEqual(
			{ x: 16 / 128, y: 33 / 128, width: 31 / 128, height: 63 / 128 }
		);
		expect(() =>
			landmarkRectangle({
				...dimensions,
				compact: true,
				sample: { points: [] },
			})
		).toThrow(/rectangle/);
	});
	it("uses a single coverage pixel of padding and signed height, even for edge pixels", () => {
		const bytes = mask.bytes.slice();
		expect(silhouetteBounds(mask)).toBeNull();
		bytes[10] = 1;
		expect(silhouetteBounds({ ...mask, bytes })).toEqual({
			x: 1 / 8,
			y: 3 / 4,
			width: 3 / 8,
			height: -3 / 4,
		});
		bytes[31] = 255;
		expect(silhouetteBounds({ ...mask, bytes })).toEqual({
			x: 1 / 8,
			y: 1,
			width: 7 / 8,
			height: -1,
		});
		expect(() =>
			silhouetteBounds({ ...mask, orientation: "bottom-left" })
		).toThrow(/silhouette/);
		expect(() => silhouetteBounds({ ...mask, width: 7 })).toThrow(/silhouette/);
	});
	it("holds a mature silhouette for three misses and restarts smoothing after a small mask", () => {
		const track = trackedSilhouette();
		const rect = { x: 0, y: 1, width: 0.5, height: -0.5 };
		expect(track({ rect })).toEqual(rect);
		expect(track({ rect: null })).toBeNull();
		track({ rect });
		const next = track({ rect: { ...rect, x: 0.5 } });
		expect(next?.x).toBeCloseTo(0.005);
		for (let i = 0; i < 3; i++) expect(track({ rect: null })).toEqual(next);
		expect(track({ rect: null })).toBeNull();
		expect(track({ rect: { ...rect, width: 0.1 } })).toBeNull();
		expect(track({ rect })).toEqual(rect);
	});
	it("follows the last center through a miss without advancing the prism before the sweep", () => {
		const next = panoramaMotion({
			...dimensions,
			rotate: 0.5,
			color: 0.5,
			speed: 0,
			intensity: 0.7,
		});
		const head = next({ sample, seconds: 0 });
		expect(head[0]).toBe(0.01);
		expect(head[3]).toBeCloseTo(0.45 + (0.1 * 64.5) / 128);
		expect(head.slice(4)).toEqual([0, 0, 0]);
		const tail = next({ sample: null, seconds: 1.3 });
		expect(tail[1]).toBeCloseTo(
			Math.PI * 1.5 + Math.PI * 2 * (0.05 - (0.1 * 31.5) / 128)
		);
		expect(tail[3]).toBe(head[3]);
		expect(tail.slice(4)).toEqual([0.8, 1, 0.7]);
	});
	it("keeps the planet's face pivot separate from its silhouette", () => {
		const next = planetMotion(dimensions);
		const first = next({ sample, mask });
		expect(first[0]).toBeCloseTo((33 + 63 * 0.6) / 128);
		expect(first.slice(1)).toEqual([0, 1, 1, 0, 0]);
		const bytes = mask.bytes.slice();
		bytes[10] = 255;
		expect(next({ sample: null, mask: { ...mask, bytes } })).toEqual([
			first[0],
			1 / 8,
			3 / 8,
			0.4,
			3 / 4,
			-3 / 4,
		]);
	});
});
