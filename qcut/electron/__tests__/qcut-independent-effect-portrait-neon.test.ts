import { describe, expect, it } from "vitest";
import {
	neonMotion,
	type Neon,
} from "../qcut-independent-effect/portrait-neon-motion.js";
import { PORTRAIT_NEONS } from "../qcut-independent-effect/portrait-neon-presets.js";

function motion({
	layout,
	values = [],
	frameRate = 24,
}: {
	layout: Neon["layout"];
	values?: number[];
	frameRate?: number;
}) {
	const profile = PORTRAIT_NEONS.find((entry) => entry.layout === layout);
	if (!profile) throw new Error("Missing neon layout");
	return neonMotion({ profile, frameRate, values });
}

describe("portrait neon clocks", () => {
	it("restores the first glow after an inactive interval while keeping the adjusted tint", () => {
		const m = motion({ layout: "cyborg", values: [0.33, 0] });
		m.update({ seconds: 0 });
		expect(m.clock()[3]).toBe(0);
		m.update({ seconds: 1 / 24 });
		expect(m.sequence()).toEqual([0]);
		expect(m.clock()).toEqual([1, 2.5, 1, 1]);
		expect(m.tint()).toEqual([0.5, 1]);
		m.update({ seconds: 2 / 24 });
		expect(m.sequence()).toEqual([1]);
		expect(m.tint()).toEqual([0.5, 0]);
		m.update({ seconds: 68 / 24 });
		expect(m.clock()[3]).toBe(0);
		m.update({ seconds: 69 / 24 });
		expect(m.clock()).toEqual([1, 2.5, 1, 1]);
		expect(m.tint()).toEqual([0.5, 0]);
		expect(m.sequence()).toEqual([0]);
	});
	it("switches from outline to distortion and selects the same palette after a seek", () => {
		const m = motion({ layout: "glitch", values: [1], frameRate: 4 });
		m.update({ seconds: 1.25 });
		expect(m.glitch()[0]).toBeCloseTo(6);
		expect(m.indices()).toEqual([]);
		const first = m.tint();
		m.update({ seconds: 2 });
		expect(m.glitch()).toEqual([-1]);
		expect(m.tint()[0]).toBe(282475249 / 2147483647);
		m.update({ seconds: 1.25 });
		expect(m.tint()).toEqual(first);
	});
	it("samples the scan strip on the current timestamp and consumes two draws per cycle", () => {
		const m = motion({ layout: "scan", values: [1] });
		m.update({ seconds: 0.25 });
		expect(m.indices()).toEqual([4]);
		expect(m.sequence()).toEqual([1]);
		expect(m.tint()[0]).toBe(282475249 / 2147483647);
		m.update({ seconds: 3.125 });
		expect(m.indices()).toEqual([4]);
		expect(m.tint()[0]).toBe(984943658 / 2147483647);
	});
});
