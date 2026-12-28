import { describe, expect, it } from "vitest";
import {
	dispersionPhase,
	dispersionMotion,
} from "../qcut-independent-effect/portrait-dispersion-motion.js";
import { PORTRAIT_DISPERSION } from "../qcut-independent-effect/portrait-dispersion-preset.js";

const phase = (seconds: number) => dispersionPhase({ speed: 0.33, seconds });

describe("particle dispersion", () => {
	it("advances noise while holding the motion tracks and animated grade", () => {
		const a = phase(0.75),
			b = phase(1.25);
		expect(Math.fround(a.progress)).toBe(Math.fround(0.258710802));
		expect(Math.fround(b.progress)).toBe(Math.fround(0.431184679));
		expect(a.motion).toBe(26 / 86);
		expect(b.motion).toBe(a.motion);
		expect(a.filter).toBe(25);
		expect(b.filter).toBe(a.filter);
		expect(phase(1.5).filter).toBe(34);
	});
	it("primes the initial frame and wraps without resetting between seeks", () => {
		expect(phase(0)).toEqual(phase(0.2));
		expect(phase(0.0625).progress).toBeLessThan(phase(0).progress);
		expect(phase(2.89).filter).toBe(84);
		expect(phase(2.9).filter).toBe(0);
		expect(phase(9).progress).toBeCloseTo(0.10453, 4);
	});
	it("limits the displacement pulse to four authored frames", () => {
		const sample = (frame: number) =>
			phase(((frame + 20) * Math.fround(2.87)) / (0.99 * 106)).quantity;
		expect(sample(52)).toBe(0.1);
		expect(sample(54)).toBeCloseTo(0.25, 5);
		expect(sample(56)).toBeCloseTo(0.15, 5);
		expect(sample(58)).toBe(0.1);
	});
	it("keeps separate matte, face-surface and animated LUT assets", () => {
		const [profile] = PORTRAIT_DISPERSION;
		expect(profile.requiresMatte).toBe(true);
		expect(profile.mesh.segments.at(-1)).toBe("mask_faceuv22994_mesh.mesh");
		expect(profile.shaders).toHaveLength(18);
		expect(profile.images).toHaveLength(2);
		expect(profile.streams[0].strips[0]).toMatchObject({
			startIndex: 0,
			digits: 5,
			frames: 85,
			width: 512,
			height: 512,
		});
	});
	it("rejects malformed clocks and missing motion tracks", () => {
		expect(() => phase(Number.NaN)).toThrow();
		expect(() => phase(-1)).toThrow();
		expect(() => dispersionPhase({ seconds: 0, speed: 1.1 })).toThrow();
		expect(() =>
			dispersionMotion({
				script: Buffer.from("local ae_attribute={}"),
				values: [],
			})
		).toThrow();
	});
});
