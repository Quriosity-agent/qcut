import { describe, expect, it } from "vitest";
import { sampleShutter } from "../qcut-independent-effect/layer-camera-shutter.js";
import {
	stretchFocus,
	stretchTiming,
} from "../qcut-independent-effect/face-stretch.js";
import { inverseLensCoefficients } from "../qcut-independent-effect/lens-polynomial.js";

describe("tracked stretch camera", () => {
	it("packs separate axes and pivots and extrapolates past the shutter center", () => {
		const samples = sampleShutter({
			previous: { x: -2, y: 0, scaleX: 1, scaleY: 2, rotation: 340 },
			current: { x: 2, y: 1, scaleX: 2, scaleY: 1, rotation: 360 },
			anchorX: 0.125,
			anchorY: -0.25,
			intensity: 0.5,
			center: -0.25,
		});
		expect(samples).toHaveLength(48);
		expect([...samples.slice(0, 8)]).toEqual([
			1, 0.75, 1.75, 1.25, 355, 0.125, -0.25, 0,
		]);
		expect([...samples.slice(-8)]).toEqual([
			3, 1.25, 2.25, 0.75, 365, 0.125, -0.25, 0,
		]);
		for (const i of [1, 2, 3, 4]) {
			expect(samples[8 * i + 4]).toBe(355 + i * 2);
			expect(samples[8 * i + 3] + samples[8 * i + 2]).toBeCloseTo(3, 5);
		}
	});
	it("centers the landmark at the authored height only during acquisition", () => {
		const nose = { x: 0.25, y: 0.375, speed: 1 };
		expect(stretchFocus({ ...nose, seconds: 0.6 })).toEqual({ x: 0, y: 0 });
		expect(stretchFocus({ ...nose, x: 0.5, y: 0.5, seconds: 1 })).toEqual({
			x: 0,
			y: 0,
		});
		const held = stretchFocus({ ...nose, seconds: 1 });
		expect(held.x).toBe(0.25);
		expect(held.y).toBeCloseTo(0.275, 6);
		const release = stretchFocus({ ...nose, seconds: 51 / 30 / 1.00001 });
		expect(release.x).toBeCloseTo(held.x / 16, 6);
		expect(release.y).toBeCloseTo(held.y / 2, 6);
		expect(stretchFocus({ ...nose, seconds: 2 })).toEqual({ x: 0, y: 0 });
	});
	it("keeps the fade on wall time even when the timeline runs 50% faster", () => {
		const values = [1, 1, 1, 1, 1];
		expect(stretchTiming({ seconds: 2, values })).toMatchObject({
			time: 3,
			speed: 1.5,
			active: true,
			tracking: false,
		});
		expect(stretchTiming({ seconds: 2.1, values })).toMatchObject({
			fade: 0,
			active: false,
		});
		expect(stretchTiming({ seconds: 3, values: [] })).toMatchObject({
			time: 3,
			speed: 1,
			fade: 0,
			active: false,
		});
		expect(
			stretchTiming({ seconds: 5, values: [0, 0, 0, 0, 0] })
		).toMatchObject({ time: 0, speed: 0, active: true, tracking: true });
	});
	it("switches inverse projection fits at high angles and clamps the pole", () => {
		expect(inverseLensCoefficients({ turn: -1 })).toEqual([0, 0]);
		expect(inverseLensCoefficients({ turn: 178 / 180 })[0]).toBeCloseTo(110.58);
		expect(inverseLensCoefficients({ turn: 179.9 / 180 })[0]).toBeCloseTo(
			2443.4
		);
		const pole = inverseLensCoefficients({ turn: 1 });
		expect(pole[0]).toBeCloseTo(117648.805, 2);
		expect(pole[1]).toBeCloseTo(4.349, 4);
		expect(inverseLensCoefficients({ turn: 1.12 })).toEqual(pole);
	});
});
