// @vitest-environment node
import { describe, it, expect } from "vitest";
import { layerNumberTracks } from "../qcut-independent-effect/layer-number-tracks.js";
import { glassFinished } from "../qcut-independent-effect/portrait-glass.js";
import { glassMaskRadius } from "../qcut-independent-effect/portrait-glass-optics.js";

const script = Buffer.from(`local ae_keyframes = {
 ["opacity#number"] = {{{0.2,0.2,0.8,0.8},{0,2},{{0},{100}},{6417},{1}}}
}`);
describe("glass portrait timing", () => {
	it("seeks scalar channels in either direction with the speed slider", () => {
		const at = layerNumberTracks({ script, speed: 1 })({ name: "opacity" });
		expect(at({ seconds: 0.5 })).toBeCloseTo(50, 0);
		expect(at({ seconds: 2 })).toBe(100);
		// The first sample uses the midpoint of the first ten-step Bezier interval.
		const t = 1 / 2048;
		const first = 100 * (0.6 * t + 1.2 * t * t - 0.8 * t * t * t);
		expect(at({ seconds: 0 })).toBeCloseTo(first, 7);
		expect(() => layerNumberTracks({ script })({ name: "unknown" })).toThrow();
	});
	it("returns to the source only when the last fade has finished", () => {
		expect(glassFinished({ seconds: 1.99999, values: [] })).toBe(false);
		expect(glassFinished({ seconds: 2, values: [] })).toBe(true);
		expect(glassFinished({ seconds: 1, values: [0.8, 1] })).toBe(true);
		expect(glassFinished({ seconds: 3.95, values: [0.8, 0] })).toBe(false);
		expect(glassFinished({ seconds: 4, values: [0.8, 0] })).toBe(true);
	});
	it("blurs the projected mask in square pixels across aspect ratios", () => {
		const portrait = glassMaskRadius({ width: 480, height: 640 });
		const wide = glassMaskRadius({ width: 640, height: 480 });
		expect(portrait.samples).toBeCloseTo(29.7);
		expect(portrait.sigmaX).toBeCloseTo(0.028, 8);
		expect(portrait.sigmaY).toBeCloseTo(0.021, 8);
		expect(portrait.u_stepX).toBeCloseTo(wide.u_stepY, 8);
		expect(portrait.u_stepY * 640).toBeCloseTo(portrait.u_stepX * 480, 8);
	});
});
