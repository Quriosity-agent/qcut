import { describe, expect, it } from "vitest";
import { luaRandom } from "../qcut-independent-effect/lua-random.js";

describe("Lua random streams", () => {
	it("matches cold draws and keeps independent sessions isolated", () => {
		const a = luaRandom(),
			b = luaRandom();
		expect(a()).toBe(16807 / 2147483647);
		expect(a()).toBe(282475249 / 2147483647);
		expect(a()).toBeCloseTo(0.75560532, 7);
		expect(b()).toBe(16807 / 2147483647);
	});
	it.each([
		0, 1, 2, 42, 131, 10007,
	])("jumps to draw %i without changing the next samples", (skip) => {
		const a = luaRandom({ seed: 5432 }),
			b = luaRandom({ seed: 5432, skip });
		for (let i = 0; i < skip; i++) a();
		expect([a(), a()]).toEqual([b(), b()]);
	});
	it("rejects invalid jumps and seeds", () => {
		for (const skip of [Infinity, Number.NaN, -1, 0.5])
			expect(() => luaRandom({ skip })).toThrow();
		expect(() => luaRandom({ seed: NaN })).toThrow();
	});
});
