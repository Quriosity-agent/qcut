import { describe, expect, it } from "vitest";
import {
	portraitSweepGraph,
	sweepMotion,
} from "../qcut-independent-effect/portrait-sweep.js";
import { PORTRAIT_SWEEPS } from "../qcut-independent-effect/portrait-sweep-presets.js";

describe("portrait sweep", () => {
	it("uses a one-tick prediction after the first frame and clamps only the reverse sweep", () => {
		for (const profile of PORTRAIT_SWEEPS) {
			const motion = sweepMotion({ profile, frameRate: 4, values: [] });
			motion.update({ seconds: 0 });
			expect(motion.angle()[0]).toBe(0);
			expect(Math.abs(motion.trail()[0])).toBe(0);
			motion.update({ seconds: 0.25 });
			expect(motion.angle()[0]).toBeCloseTo(1.51844, 6);
			motion.update({ seconds: 0.5 });
			expect(motion.angle()[0]).toBeCloseTo(
				profile.reverse ? 1.5708 : 2.27766,
				6
			);
			expect(motion.trail()[0]).toBeCloseTo(
				(profile.reverse ? -0.2 : 0.3) * Math.sin((0.27 / 1.2) * Math.PI),
				6
			);
			motion.update({ seconds: 0 });
			expect(motion.angle()[0]).toBe(0);
		}
	});
	it("restarts at the cycle boundary, retains zero controls and samples time by position", () => {
		const profile = PORTRAIT_SWEEPS[0];
		const motion = sweepMotion({ profile, frameRate: 4, values: [0, 0, 0] });
		expect(motion.range).toBe(0.5);
		expect(motion.hue).toBe(0);
		motion.update({ seconds: 2.25 });
		expect(motion.angle()[0]).toBeCloseTo((0.05 / 0.6) * 1.5708);
		motion.update({ seconds: 1 });
		expect(motion.angle()[0]).toBeCloseTo((0.625 / 0.6) * 1.5708);
		expect(() => motion.update({ seconds: Number.NaN })).toThrow();
	});
	it("constructs both four-pass blurs with quarter-sized targets and one shared mask", () => {
		for (const profile of PORTRAIT_SWEEPS) {
			const graph = portraitSweepGraph({
				profile,
				width: 1080,
				height: 1920,
				values: [],
				frameRate: 24,
				shaders: profile.shaders.map(() => Buffer.from("void main(){}")),
			});
			expect(graph.passes).toHaveLength(8);
			expect(
				graph.passes.filter((p) => p.width === 270 && p.height === 480)
			).toHaveLength(4);
		}
	});
});
