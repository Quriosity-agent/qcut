import { describe, expect, it } from "vitest";
import {
	lightningClock,
	portraitLightningGraph,
} from "../qcut-independent-effect/portrait-lightning.js";
import { PORTRAIT_LIGHTNING } from "../qcut-independent-effect/portrait-lightning-preset.js";
import { lightingKeys } from "../qcut-independent-effect/lighting-glow.js";
describe("lightning exposure", () => {
	it("starts its plate at the fourteenth 30 fps key, then holds the last flash", () => {
		const at = lightningClock({ speed: 0.33 });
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
		const at = lightningClock({ speed: 1 });
		expect(at({ seconds: 0.5, duration: 3 }).index).toBe(8);
		expect(at({ seconds: 1.5, duration: 3 }).time).toBe(0);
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
				shaders: [],
				width: 4,
				height: 4,
				values: [],
			})
		).toThrow(/Incomplete/);
	});
});
