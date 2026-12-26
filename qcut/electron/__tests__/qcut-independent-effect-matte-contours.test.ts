// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createContourReader } from "../qcut-independent-effect/matte-contours.js";

function mask({ rows }: { rows: string[] }) {
	return Uint8Array.from(rows.join(""), (c) => Number(c));
}
describe("portrait contour publication", () => {
	it("follows nonzero matte pixels along the eight-connected external border", () => {
		const read = createContourReader({ width: 5, height: 5 });
		const bytes = mask({ rows: ["01110", "10001", "10101", "10001", "01110"] });
		const original = bytes.slice();
		const [path, ...others] = read({ bytes });
		expect(path).toMatchObject({ minX: 0, maxX: 4, minY: 0, maxY: 4 });
		expect(path.points).toEqual([
			1, 0, 0, 1, 0, 2, 0, 3, 1, 4, 2, 4, 3, 4, 4, 3, 4, 2, 4, 1, 3, 0, 2, 0,
		]);
		expect(others).toEqual([]);
		expect(bytes).toEqual(original);
	});
	it("emits later components first and follows both sides of one-pixel bridges", () => {
		const read = createContourReader({ width: 5, height: 4 });
		const bytes = mask({ rows: ["11100", "00000", "00010", "10001"] });
		const paths = read({ bytes });
		expect(paths.map((p) => p.points)).toEqual([
			[0, 3],
			[3, 2, 4, 3],
			[0, 0, 1, 0, 2, 0, 1, 0],
		]);
		expect(read({ bytes: new Uint8Array(20) })).toEqual([]);
		expect(read({ bytes })).toEqual(paths);
	});
	it("handles single points, edge contact, full masks and scratch reuse", () => {
		const one = createContourReader({ width: 1, height: 1 });
		expect(one({ bytes: Uint8Array.of(1) })[0].points).toEqual([0, 0]);
		const read = createContourReader({ width: 2, height: 2 });
		expect(read({ bytes: Uint8Array.of(1, 255, 1, 1) })[0].points).toEqual([
			0, 0, 0, 1, 1, 1, 1, 0,
		]);
		expect(read({ bytes: Uint8Array.of(0, 0, 255, 0) })[0].points).toEqual([
			0, 1,
		]);
		expect(() => read({ bytes: new Uint8Array(3) })).toThrow(RangeError);
	});
	it("rejects invalid dimensions", () => {
		for (const width of [0, -1, 1.1, NaN, Infinity, 65537]) {
			expect(() => createContourReader({ width, height: 1 })).toThrow(
				RangeError
			);
		}
	});
});
