// @vitest-environment node
import { describe, expect, it } from "vitest";
import { retainedHistoryFrames } from "../qcut-independent-effect/editor-history.js";
import { extractionClock } from "../qcut-independent-effect/extraction-clock.js";
import { independentEffectProfile } from "../qcut-independent-effect/profiles.js";
import { LAYER_VHS_PRESETS } from "../qcut-independent-effect/layer-vhs-presets.js";
import {
	isVhs,
	tapeSeed,
	vhsLevels,
} from "../qcut-independent-effect/layer-vhs.js";

describe("tape signal and frame extraction", () => {
	it("retains the graded frame instead of a second copy of the ungraded input", () => {
		const profile = independentEffectProfile(LAYER_VHS_PRESETS[0]);
		expect(isVhs(profile.kind)).toBe(true);
		expect(retainedHistoryFrames({ profile })).toBe(1);
		expect(vhsLevels({ values: [] })).toEqual({
			fps: 25,
			tiles: 300,
			intensity: 0.015,
			moire: 0.29,
			strength: 1.2,
			color: 1,
		});
		expect(vhsLevels({ values: [0.72, 0.34, 0.64, 1, 0.48, 0.84] })).toEqual({
			fps: 50,
			tiles: 626,
			intensity: expect.closeTo(0.0102, 8),
			moire: expect.closeTo(0.6264, 8),
			strength: expect.closeTo(0.864, 8),
			color: 0.84,
		});
	});
	it("quantizes the seed to microseconds before wrapping each tenth of a second", () => {
		expect(tapeSeed({ seconds: 25 / 24 })).toBe(41.667);
		expect(tapeSeed({ seconds: 17 / 12 })).toBe(16.667);
		expect(tapeSeed({ seconds: 12.9999999 })).toBe(0);
	});
	it("matches the native 100 fps extraction traces across threshold ties", () => {
		for (const [rate, indices] of [
			[
				undefined,
				[0, 5, 10, 14, 19, 23, 27, 32, 37, 42, 46, 51, 55, 60, 64, 68],
			],
			[0, [0, 6, 12, 17, 23, 28, 34, 40, 46, 52, 58, 63, 68]],
			[
				1,
				[
					0, 3, 5, 7, 10, 13, 16, 19, 22, 25, 27, 30, 32, 34, 37, 39, 42, 44,
					46, 49, 51, 53, 55, 58, 60, 62, 64, 66, 68,
				],
			],
		] as const) {
			const capture = extractionClock(
				vhsLevels({ values: [undefined, undefined, undefined, rate] })
			);
			const captured = Array.from({ length: 70 }, (_, i) => i).filter((i) =>
				capture({ seconds: i / 100, duration: 1 })
			);
			expect(captured).toEqual(indices);
		}
	});
});
