import { describe, expect, it } from "vitest";
import { renderEdgeEffect } from "../qcut-independent-effect/edge.js";

const one = { width: 1, height: 1, input: Uint8Array.of(30, 40, 50, 74) };
const strip = {
	width: 11,
	height: 1,
	input: Uint8Array.from({ length: 44 }, (_, i) =>
		i % 4 === 3 || i >= 20 ? 255 : 0
	),
};

describe("edge effects", () => {
	it("keeps flat fields in screen mode and removes them in edge mode", () => {
		expect(renderEdgeEffect({ ...one, kind: "edge-tint" })).toEqual(one.input);
		expect([
			...renderEdgeEffect({ ...one, kind: "edge-fluorescence" }),
		]).toEqual([0, 0, 0, 74]);
	});
	it("resolves the half pixel radius at an odd frame size", () => {
		const source = strip.input.slice();
		const result = renderEdgeEffect({ ...strip, kind: "edge-fluorescence" });
		expect(result[1]).toBe(0);
		expect(result[2 * 4 + 1]).toBe(255);
		expect(result[7 * 4 + 2]).toBe(255);
		expect(result[8 * 4 + 1]).toBe(0);
		expect(strip.input).toEqual(source);
	});
	it("retains the baseline gain at zero intensity", () => {
		const result = renderEdgeEffect({ ...strip, kind: "edge-tint", value: 0 });
		expect(result[1]).toBe(0);
		expect(result[5]).toBe(61);
		expect(result[4]).toBeGreaterThan(result[5]);
		expect(result[6]).toBe(result[5]);
	});
	it("rejects invalid frame sizes and parameters", () => {
		expect(() =>
			renderEdgeEffect({ ...one, kind: "edge-tint", height: 0 })
		).toThrow(RangeError);
		expect(() =>
			renderEdgeEffect({ ...one, kind: "edge-tint", value: Number.NaN })
		).toThrow(RangeError);
	});
});
