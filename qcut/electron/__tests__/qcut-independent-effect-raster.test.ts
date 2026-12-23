import { describe, expect, test } from "vitest";
import { interpolatedAxis } from "../qcut-independent-effect/raster.js";

describe("non-inverted raster coordinates", () => {
	// Captured from RasterGrid::columns[x][0] and RasterGrid::rows[y][0].
	test.each([
		{ width: 1, height: 1, x: 0, y: 0, u: 0x3f000000, v: 0x3f000000 },
		{ width: 33, height: 31, x: 32, y: 15, u: 0x3f7c1f08, v: 0x3effffff },
		{ width: 854, height: 480, x: 809, y: 240, u: 0x3f72a910, v: 0x3eff7777 },
		{ width: 960, height: 540, x: 7, y: 31, u: 0x3bffffff, v: 0x3f711111 },
		{ width: 1080, height: 1920, x: 540, y: 960, u: 0x3f001e57, v: 0x3effddde },
		{
			width: 3840,
			height: 2160,
			x: 3839,
			y: 2159,
			u: 0x3f7ff777,
			v: 0x3972b9d6,
		},
		{
			width: 16384,
			height: 16384,
			x: 8192,
			y: 8192,
			u: 0x3f000200,
			v: 0x3efffc00,
		},
	])("matches C++ float bits for %j", ({ width, height, x, y, u, v }) => {
		const columns = interpolatedAxis({ length: width, other: height });
		const rows = interpolatedAxis({ length: height, other: width });
		expect(new Uint32Array(columns.buffer)[x]).toBe(u);
		expect(new Uint32Array(rows.buffer)[height - 1 - y]).toBe(v);
	});
	test("restarts interpolation at a 32-pixel tile boundary", () => {
		const columns = interpolatedAxis({ length: 854, other: 480 });
		expect(
			Array.from(new Uint32Array(columns.buffer).subarray(30, 35))
		).toEqual([0x3d124924, 0x3d1714fb, 0x3d1be0d2, 0x3d20aca9, 0x3d257881]);
	});
	test("assigns the 960x540 mosaic's first half-pixel tie to the lower cell", () => {
		const columns = interpolatedAxis({ length: 960, other: 540 });
		expect(columns[7]).toBeLessThan(7.5 / 960);
		expect(columns[8]).toBeGreaterThan(7.5 / 960);
	});
	test("preserves strictly increasing, interior pixel centers", () => {
		for (const length of [
			1, 2, 3, 31, 32, 33, 63, 64, 65, 720, 1920, 2160, 8192, 16384,
		]) {
			const coordinates = interpolatedAxis({ length, other: 479 });
			expect(coordinates).toHaveLength(length);
			expect(
				coordinates.every(
					(v, i) => v > 0 && v < 1 && (i === 0 || v > coordinates[i - 1])
				)
			).toBe(true);
		}
	});
});
