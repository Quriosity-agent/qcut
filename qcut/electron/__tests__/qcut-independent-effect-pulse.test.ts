// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
	impactFrame,
	stopFrame,
	isPulse,
} from "../qcut-independent-effect/seek-pulse.js";
import { SEEK_PULSE_PRESETS } from "../qcut-independent-effect/seek-pulse-presets.js";

describe("paired impact layers", () => {
	it("samples the flash and glow at the same float tick", () => {
		expect(impactFrame({ seconds: 0.7 }).index).toBe(21);
		expect(impactFrame({ seconds: 0.699999 }).index).toBe(20);
		expect(impactFrame({ seconds: 1 / 30 }).index).toBe(0);
		expect(impactFrame({ seconds: 1 / 30, speed: 1 }).index).toBe(1);
	});
	it("resets at the inclusive shake boundary then holds the final plate", () => {
		const first = impactFrame({ seconds: 0 });
		expect(first.x).toBeCloseTo((-14 * 0.016) / 6);
		expect(first.scale).toBe(0.92);
		expect(impactFrame({ seconds: 1 }).x).toBe(first.x);
		expect(impactFrame({ seconds: 1.25, speed: 0.2 }).x).toBe(first.x);
		expect(impactFrame({ seconds: 1.250001, speed: 0.2 }).scale).toBe(1);
		expect(impactFrame({ seconds: 1.000001 }).scale).toBe(1);
		expect(impactFrame({ seconds: 7 }).index).toBe(32);
	});
	it("keeps a nonzero minimum amplitude while the shake is active", () => {
		expect(impactFrame({ seconds: 0, intensity: 1 }).x).toBeCloseTo(
			3 * impactFrame({ seconds: 0, intensity: 0 }).x
		);
	});
});
describe("time-stop layer order and timing", () => {
	it.each([
		{ seconds: 0, index: 0, lookup: 1, range: 0 },
		{ seconds: 0.5, index: 8, lookup: 1, range: 0.05 },
		{ seconds: 2, index: 32, lookup: 1, range: 0 },
		{ seconds: 2.000001, index: 32, lookup: 2, range: 0 },
		{ seconds: 2.8, index: 32, lookup: 2, range: 0 },
		{ seconds: 2.800001, index: 32, lookup: 0, range: 0 },
	])("selects the delayed lookup at $seconds seconds", ({
		seconds,
		...sample
	}) => {
		expect(stopFrame({ seconds })).toMatchObject(sample);
	});
	it("never widens the input outside the frame", () => {
		expect(stopFrame({ seconds: 0 }).scale).toBe(1);
		expect(stopFrame({ seconds: 1 }).scale).toBeCloseTo(1 / 1.8);
		expect(stopFrame({ seconds: 12 }).scale).toBe(1);
	});
	it("dispatches only pinned profiles", () => {
		expect(isPulse("unknown")).toBe(false);
		for (const entry of SEEK_PULSE_PRESETS)
			expect(isPulse(entry.kind)).toBe(true);
	});
});
