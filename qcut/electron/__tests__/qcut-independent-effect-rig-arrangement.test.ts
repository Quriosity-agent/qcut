// @vitest-environment node
import { describe, expect, it } from "vitest";
import { luaShufflePositions } from "../qcut-independent-effect/lua-random.js";
import {
	staggeredSettings,
	arrangementCamera,
} from "../qcut-independent-effect/rig-arrangement.js";

describe("staggered accessory arrangements", () => {
	it("assigns offsets from all 78 controllers before selecting visible groups", () => {
		const slots = luaShufflePositions({ length: 78 });
		expect(slots.slice(0, 8)).toEqual([0, 35, 48, 4, 42, 30, 43, 56]);
		expect(slots.slice(39, 52).map((slot) => slot % 10)).toEqual([
			3, 8, 6, 4, 9, 7, 5, 6, 2, 2, 7, 4, 3,
		]);
		expect(new Set(slots).size).toBe(78);
		expect(luaShufflePositions({ length: 78, skip: 1 }).slice(0, 5)).toEqual([
			35, 41, 47, 19, 8,
		]);
		expect(luaShufflePositions({ length: 78 })).toEqual(slots);
	});
	it("handles empty and singleton vectors and bounds allocations", () => {
		expect(luaShufflePositions({ length: 0 })).toEqual([]);
		expect(luaShufflePositions({ length: 1 })).toEqual([0]);
		for (const length of [Infinity, -1, 0.1, 65537])
			expect(() => luaShufflePositions({ length })).toThrow(RangeError);
	});
	it("chooses one inclusive arrangement per sixth of the number slider", () => {
		const group = (amount: number) =>
			staggeredSettings({ values: [0.5, 0.5, 0, 0.25, 0.3, amount] }).amount;
		expect(
			[0, 1 / 6, 0.17, 1 / 3, 0.5, 0.5001, 2 / 3, 5 / 6, 1].map(group)
		).toEqual([1, 1, 2, 2, 3, 4, 4, 5, 6]);
		expect(staggeredSettings({ values: [] })).toEqual({
			x: 0,
			y: 0,
			size: 1,
			filter: 0.25,
			speed: 0.95,
			amount: 3,
		});
		expect(staggeredSettings({ values: [1, 0, 1, 0, 1, 0] })).toEqual({
			x: 3,
			y: -9,
			size: 2,
			filter: 0,
			speed: 2,
			amount: 1,
		});
	});
	it("scales around the scene origin and applies vertical offset in world space", () => {
		const camera = [1, 0, 0, 0, 1, 0, 0, 0, 1, -0.5, 8, -61];
		expect(arrangementCamera({ camera, y: 9, size: 2 })).toEqual([
			2, 0, 0, 0, 2, 0, 0, 0, 2, -1, 25, -82,
		]);
		expect(arrangementCamera({ camera, y: 0, size: 1 })).toEqual(camera);
		expect(camera[11]).toBe(-61);
	});
});
