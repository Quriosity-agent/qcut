// @vitest-environment node
import { describe, expect, it } from "vitest";
import { extractionClock } from "../qcut-independent-effect/extraction-clock.js";
import { retainedHistoryFrames } from "../qcut-independent-effect/editor-history.js";
import { LAYER_STUTTER_PRESETS } from "../qcut-independent-effect/layer-stutter-presets.js";
import {
	isStutter,
	stutterNoiseSource,
	stutterTime,
} from "../qcut-independent-effect/layer-stutter.js";
import { independentEffectProfile } from "../qcut-independent-effect/profiles.js";
import { historyStep } from "../qcut-independent-effect/seek-graph.js";

describe("displaced frame holds", () => {
	it("keeps the swapped pair first in both hash terms and leaves other sums alone", () => {
		const source = stutterNoiseSource({
			bytes: Buffer.from(`
uniform float u_evolution;
vec2 _2 = _1.yx;
vec2 _4 = _3.yx;
vec2 _6 = _5.xy;
vec2 a = (_1 + _2) + (_3 + _4);
vec2 b = (_1 + _2) + (_5 + _6);
`),
		});
		expect(source).toContain("#define u_evolution (qClock.y)");
		expect(source).toContain("a = (_2 + _1) + (_4 + _3)");
		expect(source).toContain("b = (_2 + _1) + (_5 + _6)");
	});
	it("scales the lattice before the octave position in both noise paths", () => {
		const source = stutterNoiseSource({
			bytes: Buffer.from(`
vec2 a = fract((_p0 * _31) / vec2(u_interpolationUVMap));
vec2 b = fract((_p0 * _42) / vec2(u_interpolationUVMap));
vec2 c = floor((_p0 * _31) / vec2(100.0));
`),
		});
		expect(source).toContain("a = fract(_p0 * (_31 * 0.001))");
		expect(source).toContain("b = fract(_p0 * (_42 * 0.001))");
		expect(source).toContain("c = floor((_p0 * _31) / vec2(100.0))");
	});
	it("uses the last capture timestamp for 3Hz extraction", () => {
		const profile = independentEffectProfile(LAYER_STUTTER_PRESETS[0]);
		expect(isStutter(profile.kind)).toBe(true);
		expect(retainedHistoryFrames({ profile })).toBe(1);
		for (const [rate, indices] of [
			[24, [0, 9, 18, 27, 36, 45]],
			[12, [0, 5, 10, 14, 19, 23, 28, 32, 37, 41, 46]],
		] as const) {
			const capture = extractionClock({ fps: 3 });
			const hits = Array.from({ length: 48 }, (_, i) => i).filter((i) =>
				capture({ seconds: i / rate, duration: 4 })
			);
			expect(hits).toEqual(indices);
		}
	});
	it("recaptures a repeated capture time but retains a short backward scrub", () => {
		const step = historyStep({
			frameRate: 24,
			capture: extractionClock({ fps: 3 }),
		});
		const frames = [
			0, 1, 5, 8, 8, 9, 18, 6, 7, 47, 50, 59, 60, 84, 84, 2, 12, 0, 1, 45, 65,
			22, 21, 22, 10, 10, 15, 16, 34,
		];
		expect(
			frames.flatMap((f, i) =>
				step({ seconds: f / 24, duration: 120 }) ? [] : [i]
			)
		).toEqual([
			0, 5, 6, 7, 9, 11, 13, 14, 15, 16, 17, 19, 20, 21, 23, 24, 25, 28,
		]);
		expect(step({ seconds: 35 / 24, duration: 121 })).toBe(0);
	});
	it("uses the untrimmed authored loop after the opening", () => {
		expect(stutterTime({ seconds: 0.16, speed: 2 })).toBeCloseTo(0.32, 8);
		expect(stutterTime({ seconds: 3, speed: 1 })).toBeCloseTo(32 / 31, 8);
		expect(stutterTime({ seconds: 3 + 61 / 31, speed: 1 })).toBeCloseTo(
			32 / 31,
			5
		);
	});
});
