import { describe, expect, it } from "vitest";
import {
	snowAtlas,
	snowPlayback,
} from "../qcut-independent-effect/face-snow.js";
import { SNOW_PROFILE } from "../qcut-independent-effect/face-gloss-snow.js";
import { pupilSurface } from "../qcut-independent-effect/face-pupil.js";

describe("Independent snowflake tears", () => {
	it("keeps empty eyebrow and lip shine slots out of the package", () => {
		const data = SNOW_PROFILE.images.map((_, i) => i);
		expect(snowAtlas({ data, empty: -1 })).toEqual([
			0, 1, 2, 3, 4, -1, 5, 6, -1, 7, 8,
		]);
		expect(() => snowAtlas({ data: data.slice(1), empty: -1 })).toThrow(
			/makeup/
		);
	});
	it("selects synchronized maps and separately timed 24fps sprites", () => {
		const sample = { points: [] };
		const state = snowPlayback({ speed: 0.2 });
		expect(state.select({ sample, seconds: 0 })).toEqual([0, 0, 0, 0, 42]);
		expect(state.visible()).toBe(false);
		expect(state.select({ sample, seconds: 1 })).toEqual([18, 18, 18, 15, 21]);
		expect(state.visible()).toBe(true);
		expect(state.select({ sample, seconds: 1.5 })).toEqual([
			23, 23, 23, 23, 33,
		]);
		expect(state.visible()).toBe(false);
	});
	it("arms blink bursts once per interval and resets on backward seeks", () => {
		const state = snowPlayback({ speed: 0.5 });
		const blink = {
			points: [],
			pupilSurface: Buffer.alloc(pupilSurface.width * 4),
		};
		state.select({ sample: blink, seconds: 5 });
		expect(state.sparkle()).toBe(false);
		expect(state.select({ sample: blink, seconds: 5.25 })[4]).toBe(6);
		expect(state.select({ sample: blink, seconds: 5.5 })[4]).toBe(12);
		expect(state.select({ sample: { points: [] }, seconds: 1 })[4]).toBe(21);
		state.select({ sample: null, seconds: 1.2 });
		expect(state.visible()).toBe(false);
		expect(state.sparkle()).toBe(false);
	});
	it("bounds all texture indices across slider extremes and fractional times", () => {
		for (const speed of [0, 0.2, 0.7, 1]) {
			const player = snowPlayback({ speed });
			const counts = SNOW_PROFILE.streams.map(({ strips }) => strips[0].frames);
			const valid = Array.from({ length: 600 }, (_, i) =>
				player.select({ sample: { points: [] }, seconds: i / 29.97 })
			).every((ids) =>
				ids.every(
					(id, index) => Number.isInteger(id) && id >= 0 && id < counts[index]
				)
			);
			expect(valid).toBe(true);
			expect(() =>
				player.select({ sample: null, seconds: Number.NaN })
			).toThrow(/time/);
		}
	});
});
