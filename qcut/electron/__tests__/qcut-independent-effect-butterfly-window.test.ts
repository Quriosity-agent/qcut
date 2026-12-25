// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	windowClips,
	windowDisplayWidth,
} from "../qcut-independent-effect/layer-window.js";
import { LAYER_WINDOW_PRESETS } from "../qcut-independent-effect/layer-window-presets.js";
import { layerVideoClock } from "../qcut-independent-effect/layer-session.js";
import { contrastUniforms } from "../qcut-independent-effect/layer-contrast.js";

const [{ clips }] = LAYER_WINDOW_PRESETS;
describe("window footage", () => {
	it.each([
		["1_1", [600, 100, 350]],
		["16_9", [600, 99, 351]],
		["1.85_1", [600, 100, 350]],
		["2_1", [600, 100, 350]],
		["2.35_1", [701, 101, 351]],
		["3_4", [450, 74, 262]],
		["4_3", [600, 100, 351]],
		["5.8", [276, 46, 162]],
		["9_16", [336, 56, 196]],
	] as const)("pairs the luma and color clips at %s", (aspect, expected) => {
		const group = windowClips({ aspect, clips });
		expect(group).toHaveLength(7);
		expect(
			group.map(({ width }, slot) =>
				windowDisplayWidth({ aspect, width, slot })
			)
		).toEqual([
			expected[0],
			expected[0],
			expected[1],
			expected[1],
			expected[0],
			expected[0],
			expected[2],
		]);
		expect(group.map(({ keyDuration }) => keyDuration)).toEqual([
			3, 3, 3.12, 3.12, 3, 3, 3,
		]);
		for (const i of [0, 2, 4]) {
			expect(group[i].height).toBe(group[i + 1].height);
			expect(group[i].file).not.toBe(group[i + 1].file);
		}
	});
	it("seeks square overlays on the movie timescale at half-frame boundaries", () => {
		const clocks = windowClips({ aspect: "1_1", clips }).map((clip) =>
			layerVideoClock({ clip, timing: {}, frameRate: 12 })
		);
		const indices = ({ frame }: { frame: number }) =>
			clocks.map((clock) => clock({ seconds: frame / 12 }).index);
		expect(indices({ frame: 11 })).toEqual([27, 27, 27, 27, 27, 27, 26]);
		expect(indices({ frame: 29 })).toEqual([72, 72, 71, 71, 72, 72, 71]);
	});
	it("uses the wide rear matte before the front pane", () => {
		const wide = windowClips({ aspect: "2.35_1", clips });
		expect(wide[1].file).toMatch(/235-700-alpha_0\.mp4$/);
		expect(wide[5].file).toMatch(/235-700-alpha\.mp4$/);
		const double = windowClips({ aspect: "2_1", clips });
		expect(double[1].file).toMatch(/21alpha\.mp4$/);
		expect(double[6].file).toMatch(/21\.guang\.mp4$/);
	});
	it("refuses missing or mismatched clip sets", () => {
		expect(() =>
			windowClips({ clips: clips.slice(1), aspect: "1_1" })
		).toThrow();
		expect(() => windowClips({ clips, aspect: "unsupported" })).toThrow();
	});
	it("binds the pane contrast slopes around the original pivot", () => {
		const panel = contrastUniforms({ intensity: 1.12, pivot: 0.43 });
		expect(panel.u_pivotSlope).toBeCloseTo(1.21435, 4);
		expect(panel.u_leftDiff).toBeCloseTo(-0.040202, 5);
		expect(panel.u_rightDiff).toBeCloseTo(0.12904, 5);
		expect(
			contrastUniforms({ intensity: 1, pivot: 0.43 }).u_xFactor
		).toBeCloseTo(4.12171, 5);
		expect(() => contrastUniforms({ intensity: NaN, pivot: 0.43 })).toThrow();
		expect(() => contrastUniforms({ intensity: 1, pivot: -1 })).toThrow();
	});
});
