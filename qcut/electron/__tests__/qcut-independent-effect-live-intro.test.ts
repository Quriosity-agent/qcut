// @vitest-environment node
import { describe, it, expect } from "vitest";
import { animationCurve } from "../qcut-independent-effect/animation-curves.js";
import { independentEffectProfile } from "../qcut-independent-effect/profiles.js";
import { retainedHistoryFrames } from "../qcut-independent-effect/editor-history.js";
import {
	introClock,
	isLiveIntro,
} from "../qcut-independent-effect/seek-live-intro.js";
import { SEEK_LIVE_INTRO_PRESETS } from "../qcut-independent-effect/seek-live-intro-presets.js";
import { historyStep } from "../qcut-independent-effect/seek-graph.js";

describe("live intro frame retention", () => {
	it("recaptures on equal timestamps, rewinds and composition changes", () => {
		const profile = independentEffectProfile(SEEK_LIVE_INTRO_PRESETS[0]);
		expect(isLiveIntro(profile.kind)).toBe(true);
		expect(retainedHistoryFrames({ profile })).toBe(1);
		const step = historyStep({ frameRate: 24, holdUntilRewind: true });
		expect(
			[0, 1, 7, 7, 13, 2, 4].map((frame) =>
				step({ seconds: frame / 24, duration: 3 })
			)
		).toEqual([0, 1, 1, 0, 1, 0, 1]);
		expect(step({ seconds: 1, duration: 4 })).toBe(0);
	});
	it("follows the curved path at the interpolated distance then holds", () => {
		const at = animationCurve({
			track: {
				v: true,
				k: [
					[0, 0, 0],
					[1, 4, 0],
					[2, 9, 0],
				],
				s: [
					{ c: [1 / 3, 8 / 3, 2 / 3, 16 / 3], p1: [0, 4], p2: [4, 4] },
					{ h: true },
				],
			},
		});
		expect(at({ seconds: 0.5 })[0]).toBeCloseTo(2, 1);
		expect(at({ seconds: 0.5 })[1]).toBeCloseTo(3, 3);
		expect(at({ seconds: 1.8 })).toEqual([4, 0]);
		expect(at({ seconds: 2 })).toEqual([9, 0]);
	});
	it("rejects truncated spatial control points", () => {
		expect(() =>
			animationCurve({
				track: {
					v: true,
					k: [
						[0, 0, 0],
						[1, 2, 3],
					],
					s: [{ c: [0, 1, 1, 2], p1: [0], p2: [0, 1] }],
				},
			})
		).toThrow(/spatial/);
	});
	it("uses the package startup values and shortens only the opening ramp", () => {
		const fields = [
			"0_RadialBlur",
			"0_Exposure",
			"0_GaussianBlur",
			"0_Scale",
			"0_Opacity",
			"1_Opacity",
			"1_Exposure",
		];
		const animation = Buffer.from(
			`local AE={${fields.map((name) => `["${name}"]={k={{0,10}},s={}}`).join(",")},["Blur_separator"]={k={{0,0,0}},s={}}}`
		);
		const initial = introClock({ animation, values: [] });
		expect(initial({ seconds: 0, historyChange: 0 }).slice(2, 5)).toEqual([
			1, 1, 10,
		]);
		expect(initial({ seconds: 0, historyChange: 1 }).slice(8, 11)).toEqual([
			0, 10, 0,
		]);
		const fast = introClock({ animation, values: [1, 0, 0.25, 0.3] });
		expect(fast({ seconds: 0.7 }).slice(8, 11)).toEqual([1, 5, 7.5]);
		expect(initial({ seconds: 2 })[0]).toBe(1);
		expect(fast({ seconds: 2 })[0]).toBe(0);
		expect(fast({ seconds: 60 })[0]).toBe(0);
	});
});
