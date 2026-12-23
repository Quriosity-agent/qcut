// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
	vinylPose,
	blossomOpacity,
} from "../qcut-independent-effect/layer-scene.js";
import {
	SUMMER_LAYOUTS,
	BLOSSOM_LAYOUTS,
} from "../qcut-independent-effect/layer-scene-layouts.js";
import {
	closestLayout,
	trackValue,
} from "../qcut-independent-effect/layer-keys.js";
import { createPlateClock } from "../qcut-independent-effect/plate.js";

describe("nested scene animation", () => {
	it("keeps the disc turning while the source has stopped", () => {
		expect(vinylPose({ time: 0.5 }).intro).toBeCloseTo(180.26367, 4);
		const middle = vinylPose({ time: 1.98 });
		expect(middle.intro).toBe(360);
		expect(middle.angle).toBeCloseTo(209.78027, 4);
		expect(middle.scale).toBeCloseTo(2.7533, 4);
		expect(vinylPose({ time: 2.96 })).toEqual({
			intro: 360,
			angle: 60,
			scale: 5,
		});
	});
	it("holds endpoints outside the key interval", () => {
		const keys = [{ start: 1, end: 2, from: -2, to: 3 }] as const;
		expect(trackValue({ keys, time: 0 })).toBe(-2);
		expect(trackValue({ keys, time: 2 })).toBe(3);
	});
	it("selects pivots separately from position in each aspect", () => {
		const wide = closestLayout({ layouts: BLOSSOM_LAYOUTS, aspect: 16 / 9 });
		expect(wide[0].pivotX).toBeCloseTo(7 / 12);
		expect(wide[1].pivotX).toBeUndefined();
		expect(
			closestLayout({ layouts: SUMMER_LAYOUTS, aspect: 3 / 4 })[1].clamp
		).toBe(true);
		expect(
			closestLayout({ layouts: SUMMER_LAYOUTS, aspect: 1 })[1].clamp
		).toBeUndefined();
		expect(
			closestLayout({ layouts: SUMMER_LAYOUTS, aspect: 3 / 4 })[4].scale
		).toBeCloseTo(0.64);
	});
	it("clips additive opacity before and after the flat interval", () => {
		expect(blossomOpacity({ time: 0, level: 0.8 })).toBe(0);
		expect(blossomOpacity({ time: 0.2, level: 0.2 })).toBe(0);
		expect(blossomOpacity({ time: 1, level: 0.75 })).toBe(0.75);
		expect(blossomOpacity({ time: 2.78 })).toBeCloseTo(0.5, 2);
		expect(blossomOpacity({ time: 2.96 })).toBe(0);
	});
	it("primes the first cycle once even when a seek skips the wrap", () => {
		const profile = { fps: 25, frames: 75, initialSpeed: 1, cycleDuration: 3 };
		const settings = { profile, frameRate: 24, value: 0.72 };
		const once = createPlateClock({ ...settings, primeOnce: true });
		const ordinary = createPlateClock(settings);
		expect(once({ seconds: 46 / 24 }).index).toBe(1);
		expect(ordinary({ seconds: 46 / 24 }).index).toBe(0);
		expect(once({ seconds: 1 / 24 }).index).toBe(1);
		expect(once({ seconds: 46 / 24 }).index).toBe(1);
	});
});
