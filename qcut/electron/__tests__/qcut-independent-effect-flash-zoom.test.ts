import { describe, expect, it } from "vitest";
import {
	flashZoomTime,
	portraitFlashZoom,
} from "../qcut-independent-effect/portrait-flash-zoom.js";
import { PORTRAIT_FLASH_ZOOM } from "../qcut-independent-effect/portrait-flash-zoom-preset.js";

describe("flash zoom", () => {
	it("retains the reset image until the first burst and repeats the ten-frame pulse", () => {
		const at = (seconds: number) => flashZoomTime({ seconds, speed: 0.33 });
		expect(at(0).active).toBe(false);
		expect(at(0.4124).active).toBe(false);
		expect(at(0.4126).active).toBe(true);
		expect(at(0.75).time).toBeCloseTo(14.8736842);
		expect(at(0.75 + 1 / 2.4).time).toBeCloseTo(at(0.75).time);
	});
	it("uses the two slopes of the speed control", () => {
		expect(flashZoomTime({ seconds: 0.5, speed: 0 }).active).toBe(false);
		expect(flashZoomTime({ seconds: 0.5, speed: 1 }).time).toBeCloseTo(
			20 * (0.175 + 9 / 19)
		);
		expect(() => flashZoomTime({ seconds: Infinity, speed: 0 })).toThrow(
			/clock/
		);
		expect(() => flashZoomTime({ seconds: 0, speed: NaN })).toThrow(/clock/);
	});
	it("requires both intensity tables and all material stages before starting", () => {
		const [preset] = PORTRAIT_FLASH_ZOOM;
		expect(preset.requiresMatte).toBe(true);
		expect(preset.images.map(({ width, height }) => [width, height])).toEqual([
			[289, 17],
			[289, 17],
		]);
		expect(preset.shaders).toHaveLength(20);
		expect(() =>
			portraitFlashZoom({
				width: 48,
				height: 64,
				maskWidth: 8,
				maskHeight: 12,
				values: [],
				shaders: [],
				script: Buffer.alloc(0),
				readMask: () => {
					throw new Error("mask requested");
				},
			})
		).toThrow(/Incomplete/);
	});
});
