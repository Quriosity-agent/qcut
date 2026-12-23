// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readCurveSet } from "../qcut-independent-effect/animation-curves.js";
import {
	captureSize,
	retimeSlots,
} from "../qcut-independent-effect/seek-retime.js";

function timeline({ rate = 60 }: { rate?: number } = {}) {
	const pick = retimeSlots({ frameRate: rate });
	return ({
		index,
		requested = 1,
		duration = 6,
	}: {
		index: number;
		requested?: number;
		duration?: number;
	}) => pick({ seconds: index / rate, duration, requested });
}
describe("timestamped source captures", () => {
	it("loads the nearest slot before sampling the first frame", () => {
		const pick = timeline();
		expect(pick({ index: 0, requested: 0 })).toEqual({ read: 1, write: 1 });
		expect(pick({ index: 1 })).toEqual({ read: 1, write: 2 });
		expect(pick({ index: 2, requested: 3 })).toEqual({ read: 3, write: 3 });
		expect(pick({ index: 2, requested: 3 })).toEqual({ read: 3, write: 3 });
	});
	it("chooses the more recent of two equidistant indices, with a two-slot limit", () => {
		const pick = timeline({ rate: 24 });
		pick({ index: 0 });
		expect(pick({ index: 1, requested: 2 })).toEqual({ read: 3, write: 3 });
		expect(pick({ index: 2, requested: 4 })).toEqual({ read: 3, write: 6 });
		expect(pick({ index: 3, requested: 10 })).toEqual({ read: 8, write: 8 });
		expect(pick({ index: 4, requested: 14 })).toEqual({ read: 0, write: 11 });
	});
	it("keeps the last subframe inside a bin and stops capturing after slot 17", () => {
		const pick = timeline({ rate: 120 });
		for (let index = 0; index < 34; index++) {
			expect(pick({ index, requested: 1 })).toEqual({
				write: 1 + Math.floor(index / 2),
				read: 1,
			});
		}
		expect(pick({ index: 34, requested: 17 })).toEqual({ read: 17, write: 0 });
	});
	it("forgets previous slots on discontinuities and duration changes", () => {
		const pick = timeline();
		pick({ index: 0 });
		expect(pick({ index: 21 })).toEqual({ read: 0, write: 0 });
		expect(pick({ index: 0 })).toEqual({ read: 1, write: 1 });
		pick({ index: 1 });
		pick({ index: 2 });
		expect(pick({ index: 3, duration: 7 })).toEqual({ read: 0, write: 4 });
	});
	it("does not re-use the last cycle's captures", () => {
		const pick = timeline();
		for (let index = 0; index < 84; index++) pick({ index });
		expect(pick({ index: 84, requested: 8 })).toEqual({ read: 0, write: 1 });
	});
	it.each([
		[1920, 1080, 1080, 607],
		[1080, 1920, 607, 1080],
		[480, 640, 480, 640],
		[1, 8192, 1, 1080],
	])("limits each capture surface at %s × %s", (width, height, w, h) => {
		expect(captureSize({ width, height })).toEqual({ width: w, height: h });
	});
});
describe("compact AE handles", () => {
	const read = ({ curve }: { curve: string }) =>
		readCurveSet({
			text: 'local AE={ ["T"]={d=1,k={{0,0},{1,1}},s={' + curve + "}}}",
			name: "AE",
			tracks: ["T"],
		})[0];
	it("supports compact cubic control points", () => {
		const f = read({
			curve: "{c={{.333333333,.333333333,.666666667,.666666667}}}",
		});
		expect(f({ seconds: 0 })).toEqual([0]);
		expect(f({ seconds: 0.5 })[0]).toBeCloseTo(0.5, 2);
		expect(f({ seconds: 1 })).toEqual([1]);
	});
	it("keeps a held interval fixed up to its boundary", () => {
		const f = read({ curve: "{h=true}" });
		expect(f({ seconds: 0.999 })).toEqual([0]);
		expect(f({ seconds: 1 })).toEqual([1]);
	});
	it("rejects incomplete or extra handle coordinates", () => {
		for (const curve of ["{c={{0,0,1}}}", "{c={{0,0,1,1,1}}}"])
			expect(() => read({ curve })).toThrow();
	});
});
