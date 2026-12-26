import { describe, it, expect } from "vitest";
import { writeLayerTransform } from "../qcut-independent-effect/animation-transform.js";

const view = { width: 800, height: 400 };
const layer = { ...view, x: 400, y: 200 };
describe("inverse AE transforms", () => {
	it("writes a packed matrix at a sample offset and converts pixel translations to UV", () => {
		const output = new Float32Array(18).fill(9);
		writeLayerTransform({
			output,
			planes: [{ ...layer, x: 500, y: 100, scale: 2, scaleY: 1 }],
			viewport: view,
			offset: 9,
		});
		expect(Array.from(output.subarray(0, 9))).toEqual(Array(9).fill(9));
		expect(Array.from(output.subarray(9))).toEqual([
			0.5, 0, 0, 0, 1, 0, 0.1875, 0.25, 1,
		]);
	});
	it("rotates the parent before applying a child's pivot and scale", () => {
		const output = new Float32Array(9);
		writeLayerTransform({
			output,
			planes: [
				{ ...layer, rotation: 90 },
				{ ...layer, x: 390, y: 150, scale: 2, anchorX: 0, anchorY: 0 },
			],
		});
		const [a, b, , c, d, , tx, ty] = output;
		expect(a * 420 + c * 204 + tx).toBeCloseTo(7, 5);
		expect(b * 420 + d * 204 + ty).toBeCloseTo(15, 5);
	});
	it("rejects singular layers, invalid dimensions and out-of-bounds writes", () => {
		const output = new Float32Array(9);
		for (const planes of [
			[],
			[{ ...layer, scale: 0 }],
			[{ ...layer, height: -1 }],
			[{ ...layer, rotation: NaN }],
		]) {
			expect(() => writeLayerTransform({ output, planes })).toThrow();
		}
		expect(() =>
			writeLayerTransform({ output, planes: [layer], offset: 1 })
		).toThrow();
	});
});
