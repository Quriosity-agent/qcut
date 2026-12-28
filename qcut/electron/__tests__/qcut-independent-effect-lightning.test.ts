import { describe, expect, it } from "vitest";
import {
	lightningClock,
	portraitLightningGraph,
} from "../qcut-independent-effect/portrait-lightning.js";
import { PORTRAIT_LIGHTNING } from "../qcut-independent-effect/portrait-lightning-preset.js";
import { lightingKeys } from "../qcut-independent-effect/lighting-glow.js";
describe("lightning exposure", () => {
	it("starts its plate at the fourteenth 30 fps key, then holds the last flash", () => {
		const at = lightningClock({ speed: 0.33, frameRate: 4 });
		const sample = (seconds: number) => at({ seconds, duration: 2 });
		expect(
			[0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75].map((t) => sample(t).index)
		).toEqual([0, 0, 0, 8, 15, 23, 30, 30]);
		expect(sample(0.75).time).toBeCloseTo(22.13875);
		expect(sample(1.75).fade).toBe(1);
		expect(sample(2.75).fade).toBe(0.5);
		expect(sample(3.1).index).toBe(0);
		expect(at({ seconds: 3.1, duration: 6 }).fade).toBe(1);
		expect(() => sample(Number.NaN)).toThrow(/time/);
	});
	it("scales composition time and leaves overlay frame rate fixed", () => {
		const at = lightningClock({ speed: 1, frameRate: 30 });
		expect(at({ seconds: 0.5, duration: 3 }).index).toBe(8);
		expect(at({ seconds: 1.5, duration: 3 }).time).toBe(0);
	});
	it("reconstructs the decoder start when sparse sampling misses the plate zero", () => {
		const sparse = lightningClock({ speed: 0.33, frameRate: 2 });
		const dense = lightningClock({ speed: 0.33, frameRate: 30 });
		const sample = (seconds: number) => sparse({ seconds, duration: 30 }).index;
		expect([1, 4, 7, 10, 10.5, 11, 13, 16, 19].map(sample)).toEqual([
			15, 15, 15, 13, 28, 29, 13, 12, 12,
		]);
		expect(dense({ seconds: 10, duration: 30 }).index).toBe(14);
		expect(sample(10)).toBe(13);
		expect(() => lightningClock({ speed: 0.33, frameRate: 0 })).toThrow(/rate/);
	});
	it("ignores spatial handles in the legacy position animation", () => {
		const script = Buffer.from(
			'local ae_attribute = {["pos"]={{{0,0,1,1},{0,2},{{1,2,0},{3,4,0},{8,4,0},{8,8,0}},{6413},{0}}}}'
		);
		const key = lightingKeys({ script });
		expect(key({ name: "pos", axis: 1 })({ time: 1 })).toBeCloseTo(3);
	});
	it("requires all channel blur passes, without a vision or segmentation model", () => {
		const [preset] = PORTRAIT_LIGHTNING;
		expect(preset.requiresMatte).toBe(false);
		expect(preset.shaders).toHaveLength(13);
		expect(() =>
			portraitLightningGraph({
				script: Buffer.alloc(0),
				frameRate: 30,
				shaders: [],
				width: 4,
				height: 4,
				values: [],
			})
		).toThrow(/Incomplete/);
	});
});
