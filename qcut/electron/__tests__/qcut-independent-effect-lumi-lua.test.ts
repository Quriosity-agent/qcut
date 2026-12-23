// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	isLumiLua,
	featherKernel,
	lumiLuaClock,
} from "../qcut-independent-effect/lumi-lua.js";
import { LUMI_LUA_PRESETS } from "../qcut-independent-effect/lumi-lua-presets.js";

describe("Lumi animation clocks", () => {
	it("selects only registered Lua scenes and binds local assets", () => {
		expect(isLumiLua("spin-focus")).toBe(false);
		for (const p of LUMI_LUA_PRESETS) {
			expect(isLumiLua(p.kind)).toBe(true);
			expect(p.animation.sha256).toMatch(/^[0-9a-f]{64}$/);
			expect(p.fragment.file).toMatch(/\.frag$/);
		}
	});
	it("distinguishes a missing adjustment from zero strength", () => {
		const frame = {
			kind: "lumi-negative",
			seconds: 0,
			width: 320,
			height: 180,
		} as const;
		expect(lumiLuaClock({ ...frame, values: [] })).toEqual([1, 1]);
		expect(lumiLuaClock({ ...frame, values: [0, 0.34] })).toEqual([0, 0.34]);
	});
	it("restores the torch sweep across seeks, speed changes and loop boundaries", () => {
		const frame = {
			kind: "lumi-torch",
			width: 320,
			height: 180,
			values: [],
		} as const;
		expect(lumiLuaClock({ ...frame, seconds: 2.95 })).toEqual([1, -330]);
		expect(lumiLuaClock({ ...frame, seconds: 3 })).toEqual([0, -194]);
		expect(lumiLuaClock({ ...frame, seconds: 0.6, values: [1] })).toEqual([
			0.15, -76,
		]);
		expect(lumiLuaClock({ ...frame, seconds: 2.4, values: [0] })).toEqual([
			0.15, -76,
		]);
	});
	it.each([
		{ width: 9, height: 16, first: 1, cut: 10 },
		{ width: 3, height: 4, first: 0, cut: 11 },
		{ width: 1, height: 1, first: 0, cut: 11 },
		{ width: 4, height: 3, first: 1, cut: 11 },
		{ width: 16, height: 9, first: 0, cut: 11 },
	])("uses the $width by $height horse animation", ({
		width,
		height,
		first,
		cut,
	}) => {
		const frame = {
			kind: "lumi-horse",
			width,
			height,
			values: [undefined, 0.34],
		} as const;
		expect(lumiLuaClock({ ...frame, seconds: (cut - 0.01) / 30 })).toEqual([
			0.68,
			first,
		]);
		expect(lumiLuaClock({ ...frame, seconds: (cut + 0.01) / 30 })).toEqual([
			0.68,
			1 - first,
		]);
		expect(lumiLuaClock({ ...frame, seconds: 3 })).toEqual([0.68, first]);
	});
	it("reconstructs both shared horse layers in draw order", () => {
		const frame = {
			kind: "lumi-horse",
			width: 4,
			height: 3,
			values: [],
		} as const;
		expect(lumiLuaClock({ ...frame, seconds: 1.5 })).toEqual([1, 1, 1]);
		expect(lumiLuaClock({ ...frame, seconds: 2.6 })).toEqual([1, 1, 1]);
		expect(lumiLuaClock({ ...frame, seconds: 2.600001 })).toEqual([1, 0]);
	});
	it("applies the countdown's spatial entrance and per-digit scale curves", () => {
		const frame = {
			kind: "lumi-countdown",
			width: 3,
			height: 4,
			values: [],
		} as const;
		expect(lumiLuaClock({ ...frame, seconds: 0 })[1]).toBeCloseTo(-0.85556);
		expect(lumiLuaClock({ ...frame, seconds: 0.9 })).toEqual([0.5, -0, 0]);
		expect(lumiLuaClock({ ...frame, seconds: 1.4 }).slice(2)).toEqual([1, 0.6]);
		expect(lumiLuaClock({ ...frame, seconds: 1.400001 })).toHaveLength(3);
		expect(lumiLuaClock({ ...frame, seconds: 2.2 })[2]).toBe(2);
		expect(lumiLuaClock({ ...frame, seconds: 1.25, values: [1, 0] })[0]).toBe(
			0
		);
	});
});

describe("Torch feather sampling", () => {
	it.each([
		0.018, 0.045, 0.27, 0.54, 1.024,
	])("conserves energy with pixel spacing %f", (spacing) => {
		const { center, taps } = featherKernel({ spacing });
		expect(
			center + taps.reduce((sum, pair) => sum + 2 * pair.weight, 0)
		).toBeCloseTo(1, 11);
		expect(taps.length).toBeLessThan(260);
		for (const { offset, weight } of taps) {
			expect(offset).toBeGreaterThanOrEqual(1);
			expect(weight).toBeGreaterThan(0);
		}
	});
	it("reproduces the original symmetric 500-step sum on a hard edge", () => {
		const spacing = 0.27;
		const { center, taps } = featherKernel({ spacing });
		const edge = ({ x }: { x: number }) => Math.min(1, Math.max(0, x - 36));
		let total = 0,
			sum = 0;
		for (let i = 0; i < 500; i++) {
			const weight = Math.exp((-0.5 * (i / 500) ** 2) / 0.09);
			sum +=
				(weight * (edge({ x: i * spacing }) + edge({ x: -i * spacing }))) / 2;
			total += weight;
		}
		const compressed = taps.reduce(
			(value, { weight, offset }) =>
				value + weight * (edge({ x: offset }) + edge({ x: -offset })),
			center * edge({ x: 0 })
		);
		expect(compressed).toBeCloseTo(sum / total, 11);
		expect(taps).toHaveLength(68);
	});
});
