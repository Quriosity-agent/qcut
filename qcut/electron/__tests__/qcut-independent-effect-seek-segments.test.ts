// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	focusTiming,
	impactIndex,
	isSegment,
} from "../qcut-independent-effect/seek-segments.js";
import { SEEK_SEGMENTS_PRESETS } from "../qcut-independent-effect/seek-segments-presets.js";
import { streamIndex } from "../qcut-independent-effect/seek-stream.js";

describe("single-play seek materials", () => {
	it("pins every stage and the complete indexed strip", () => {
		for (const preset of SEEK_SEGMENTS_PRESETS) {
			expect(isSegment(preset.kind)).toBe(true);
			for (const pin of [
				preset.fragment,
				...preset.stages,
				...preset.streams[0].strips,
			]) {
				expect(pin.sha256).toMatch(/^[0-9a-f]{64}$/);
				expect(pin.size).toBeGreaterThan(0);
			}
			expect(preset.streams[0].paletteAlpha).toBe(true);
		}
		expect(isSegment("surface-blur")).toBe(false);
	});
	it("holds the last iris mask while leaving both blur axes on the zoom clock", () => {
		const { clock, streamSpeed } = focusTiming({ rate: 0 });
		const at = (seconds: number) =>
			streamIndex({
				seconds,
				speed: streamSpeed,
				fps: 30,
				frames: 23,
				hold: true,
			});
		expect([at(0), at(1), at(2), at(200), at(1)]).toEqual([0, 15, 22, 22, 15]);
		expect(clock({ seconds: 1 / 3 })).toEqual([0.1666665]);
		expect(focusTiming({}).streamSpeed).toBe(1);
		expect(focusTiming({ rate: 1 }).streamSpeed).toBe(2);
	});
	it.each([
		{ frameRate: 10, first: 6, indices: [1, 3, 3, 4, 6, 8, 9, 11, 12, 14] },
		{ frameRate: 100, first: 70, indices: [0, 0, 0, 0, 0, 0, 1, 1, 1, 1] },
		{ frameRate: 24, first: 16, indices: [0, 0, 1, 2, 2, 3, 4, 4, 5, 6] },
		{ frameRate: 30, first: 20, indices: [0, 0, 1, 1, 2, 2, 3, 3, 4, 4] },
		{ frameRate: 60, first: 42, indices: [0, 0, 0, 1, 1, 1, 1, 2, 2, 2] },
	])("seeks to the same hit frames at $frameRate fps", ({
		frameRate,
		first,
		indices,
	}) => {
		const at = (frame: number) =>
			impactIndex({ seconds: frame / frameRate, frameRate });
		expect(at(first - 1)).toBe(-1);
		expect(indices.map((_, i) => at(first + i))).toEqual(indices);
		expect(at(frameRate * 180)).toBe(-1);
		expect(at(first)).toBe(indices[0]);
	});
	it("reconstructs a duplicate-seek run after direct jumps", () => {
		expect(impactIndex({ seconds: 151 / 200, frameRate: 200 })).toBe(1);
		expect(impactIndex({ seconds: 150 / 200, frameRate: 200 })).toBe(0);
		expect(impactIndex({ seconds: 151 / 200, frameRate: 200 })).toBe(1);
	});
	it("rejects invalid impact timestamps", () => {
		for (const frameRate of [0, -1, Number.NaN, Infinity, 241])
			expect(() => impactIndex({ seconds: 0, frameRate })).toThrow(RangeError);
		for (const seconds of [-1, Number.NaN, Infinity])
			expect(() => impactIndex({ seconds, frameRate: 24 })).toThrow(RangeError);
	});
});
