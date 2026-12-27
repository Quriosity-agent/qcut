// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
	independentEffectLibrary,
	independentEffectProfile,
	effectControls,
} from "../qcut-independent-effect/profiles.js";
import { PORTRAIT_PENCILS } from "../qcut-independent-effect/portrait-pencil-presets.js";
import {
	pencilReader,
	strokePairs,
} from "../qcut-independent-effect/matte-pencil.js";
import {
	pencilSeed,
	pencilTime,
	pencilGraph,
} from "../qcut-independent-effect/portrait-pencil.js";
import { matteOptions } from "../qcut-independent-effect/vision-capture.js";

const grid = { width: 128, height: 224 };
function silhouette() {
	const bytes = new Uint8Array(grid.width * grid.height);
	for (let y = 16; y < 200; y++)
		bytes.fill(1, y * grid.width + 23, y * grid.width + 96);
	return bytes;
}
describe("pencil outline", () => {
	it("uses the surround panel and has no synthetic slider", () => {
		const [profile] = PORTRAIT_PENCILS;
		expect(independentEffectProfile(profile)).toBe(profile);
		expect(matteOptions({ profile })).toEqual({
			backend: "portrait",
			short: 128,
		});
		expect(effectControls({ profile })).toEqual([]);
		const { categories, effects } = independentEffectLibrary();
		expect(effects.find((v) => v.effectId === profile.effectId)).toMatchObject({
			panel: "face-prop",
			name: "手绘描边",
			categoryIds: ["34203"],
		});
		expect(categories.find((v) => v.id === "34203")?.name).toBe("环绕");
		expect(() =>
			independentEffectProfile({ ...profile, packageHash: "" })
		).toThrow();
	});
	it("trims the loop at microsecond precision before evaluating the width", () => {
		expect(pencilTime({ seconds: 1.999989 })).toBe(1.999989);
		expect(pencilTime({ seconds: 1.99999 })).toBe(0);
		expect(pencilTime({ seconds: 19 / 12 })).toBe(1.583333);
		expect(pencilTime({ seconds: 43 / 12 })).toBe(1.583343);
		expect(pencilTime({ seconds: 140 })).toBe(0.0007);
	});
	it("preserves host timestamp rounding on both sides of the grain wrap", () => {
		expect(pencilSeed({ seconds: 0 })).toBe(0);
		expect(Math.fround(pencilSeed({ seconds: 1 / 24 }))).toBe(
			Math.fround(41.667)
		);
		expect(pencilSeed({ seconds: 32 })).toBeGreaterThan(0);
		for (const seconds of [128, 128.5, 129, 129.5, 130, 130.5])
			expect(Math.fround(pencilSeed({ seconds }))).toBe(100);
		expect(pencilSeed({ seconds: 131 })).toBe(0);
	});
	it("stops part way through a segment by arc length", () => {
		const path = new Float32Array([0, 0, 30, 0, 30, 10, 0, 10]);
		const slots = new Float32Array(20);
		const count = strokePairs({
			path,
			offset: 0,
			pad: 0,
			grid,
			progress: 0.25,
			slots,
		});
		expect(count).toBe(1);
		expect((slots[4] + slots[6]) * 0.5).toBeCloseTo(40 / 127 - 1);
		expect((slots[5] + slots[7]) * 0.5).toBeCloseTo(1);
	});
	it("keeps an independent terminal pair for each layer and discards the closing sample", () => {
		const read = pencilReader(grid);
		const slots = new Float32Array(8192);
		const bytes = silhouette(),
			original = bytes.slice();
		const { inner, outer } = read({ slots, bytes, progress: 1, spread: 0 });
		expect(inner).toBe((72 + 183) * 2 - 1);
		expect(outer).toBe(inner);
		const n = (inner + 1) * 4;
		expect(slots.slice(n, n * 2)).toEqual(slots.slice(0, n));
		expect(
			read({ slots, bytes, progress: 1, spread: 20 }).outer
		).toBeGreaterThan(inner);
		expect(bytes).toEqual(original);
		expect(slots.every(Number.isFinite)).toBe(true);
		expect(read({ slots, bytes, progress: 1 }).outer).toBe(0);
	});
	it("preserves the 128 pixel edge through tall, wide and border-touching silhouettes", () => {
		for (const [width, height] of [
			[128, 4096],
			[4096, 128],
			[128, 128],
		]) {
			const read = pencilReader({ width, height });
			const slots = new Float32Array(8192),
				bytes = new Uint8Array(width * height);
			for (let j = 0; j < 64; j++) bytes.fill(255, j * width, j * width + 72);
			const { inner, outer } = read({ slots, bytes, progress: 1, spread: 20 });
			expect(inner).toBe(267);
			expect(outer).toBeGreaterThan(inner);
			expect(slots.every(Number.isFinite)).toBe(true);
		}
	});
	it("does not expose an old segment on a lost subject or an exhausted stream", () => {
		const read = pencilReader(grid),
			bytes = silhouette();
		const slots = new Float32Array(40);
		expect(read({ bytes, slots, progress: 1, spread: 0 })).toEqual({
			inner: 8,
			outer: 0,
		});
		bytes.fill(0);
		expect(read({ bytes, slots, progress: 1, spread: 20 })).toEqual({
			inner: 0,
			outer: 0,
		});
		bytes[30] = 5;
		expect(read({ bytes, slots, progress: 1 })).toEqual({ inner: 0, outer: 0 });
	});
	it("rejects truncated and non-finite inputs before building the stroke", () => {
		const read = pencilReader(grid),
			bytes = silhouette(),
			slots = new Float32Array(40);
		for (const [width, height] of [
			[127, 128],
			[129, 130],
			[4097, 128],
			[NaN, 128],
		])
			expect(() => pencilReader({ width, height })).toThrow();
		expect(() =>
			read({ bytes: bytes.slice(10), slots, progress: 1 })
		).toThrow();
		expect(() => read({ bytes, slots, progress: NaN })).toThrow();
		expect(() =>
			read({ bytes, slots, progress: 1, spread: Infinity })
		).toThrow();
		expect(() => read({ bytes, slots: slots.slice(1), progress: 1 })).toThrow();
		expect(() =>
			pencilGraph({
				...grid,
				maskWidth: 128,
				maskHeight: 224,
				script: Buffer.alloc(0),
				shaders: [],
				values: [],
			})
		).toThrow("Incomplete pencil material");
	});
});
