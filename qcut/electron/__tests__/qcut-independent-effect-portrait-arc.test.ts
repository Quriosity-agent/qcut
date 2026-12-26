import { describe, expect, it } from "vitest";
import { PORTRAIT_ARCS } from "../qcut-independent-effect/portrait-arc-presets.js";
import { arcMotion } from "../qcut-independent-effect/portrait-arc.js";
import {
	sweepAngle,
	shiftedColor,
} from "../qcut-independent-effect/portrait-contour.js";

describe("arc contour and background sequence", () => {
	it("draws the predicted texture tick while the line controller displays the prior update", () => {
		const m = arcMotion({
			profile: PORTRAIT_ARCS[0],
			frameRate: 4,
			values: [],
		});
		m.update({ seconds: 0 });
		expect(m.active()).toEqual([0]);
		m.update({ seconds: 0.25 });
		expect(m.sweep()[1]).toBe(0);
		expect(m.indices()).toEqual([4]);
		m.update({ seconds: 0.5 });
		expect(m.indices()).toEqual([8]);
		expect(m.sweep()[0]).toBeCloseTo(269.55);
		m.update({ seconds: 0.75 });
		expect(m.sweep()[1]).toBe(0);
		m.update({ seconds: 1.5 });
		expect(m.active()).toEqual([0]);
	});
	it("holds the authored angle when the first update skips the lead in", () => {
		const m = arcMotion({
			profile: PORTRAIT_ARCS[0],
			frameRate: 4,
			values: [1],
		});
		m.update({ seconds: 0.25 });
		m.update({ seconds: 0.5 });
		expect(m.indices()).toEqual([20]);
		expect(m.sweep()).toEqual([263.87405, 1]);
	});
	it("toggles once per update and keeps the last angle outside the beam interval", () => {
		const beam = sweepAngle({ duration: 2 });
		for (const [time, angle, flag] of [
			[0, 0, 0],
			[0.25, 225, 1],
			[0.5, 225, 0],
			[0.51, 225, 1],
			[0.52, 225, 0],
			[1, 225, 1],
			[1.5, 270, 1],
			[1.75, 225, 1],
			[2, 225, 1],
		]) {
			beam.update({ time });
			expect(beam.get()).toEqual([angle, flag]);
		}
	});
	it("keeps controller hue rotation separate from the foreground material", () => {
		const c = shiftedColor({ hue: 0.37, rgb: [168, 230, 200] });
		expect(c[0]).toBeCloseTo(0.8163, 4);
		expect(c[1]).toBeCloseTo(0.64656, 4);
		expect(c[2]).toBeCloseTo(0.88224, 4);
		expect(c[3]).toBe(1);
	});
});
