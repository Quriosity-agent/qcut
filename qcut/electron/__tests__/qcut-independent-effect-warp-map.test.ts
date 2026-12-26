import { describe, it, expect } from "vitest";
import {
	gridPoints,
	interval,
	projectTriangles,
	deform,
} from "../qcut-independent-effect/warp-map.js";
import type { WarpTemplate } from "../qcut-independent-effect/warp-asset.js";

const reference = new Float32Array([0, 0, 10, 0, 0, 10, 10, 10]);
const target = reference.map((v, i) => v + (i % 2 ? 3 : 1));
const triangles = Uint16Array.of(0, 1, 2, 1, 3, 2);
const layout = { source: reference, target, triangles, width: 14, height: 14 };
describe("face surface mapping", () => {
	it("maps irregularly displaced points in either half of the cell", () => {
		const points = new Float32Array([2, 4, 8, 8, 4, 1, 11, 12, -1, -4, 10, 10]);
		const before = points.slice();
		const { xy, hits } = projectTriangles({ ...layout, points });
		expect([...hits]).toEqual([1, 1, 1, 0, 0, 1]);
		expect([...xy]).toEqual([3, 7, 9, 11, 5, 4, 11, 12, -1, -4, 11, 13]);
		expect(points).toEqual(before);
	});
	it("distinguishes subpixel scanlines from integer reference coverage", () => {
		const points = new Float32Array([10.3, 5, 10.6, 5, -0.1, 5, 5, 10.2]);
		expect([...projectTriangles({ ...layout, points }).hits]).toEqual([
			0, 0, 1, 0,
		]);
		expect([
			...projectTriangles({ ...layout, points, canonical: true }).hits,
		]).toEqual([1, 0, 1, 1]);
	});
	it("uses the last covering triangle and never touches inactive points", () => {
		const points = new Float32Array([2, 2, 4, 5, 8, 8]);
		const { xy, hits } = projectTriangles({
			...layout,
			points,
			source: new Float32Array([...reference, ...reference]),
			target: new Float32Array([...reference, ...target]),
			triangles: Uint16Array.of(0, 1, 2, 4, 5, 6, 3, 3, 3),
			active: new Uint8Array([1, 0, 1]),
		});
		expect([...hits]).toEqual([1, 0, 0]);
		expect([...xy]).toEqual([3, 5, 4, 5, 8, 8]);
	});
	it("brackets exact coordinates and the end points of nonuniform axes", () => {
		const axis = Float32Array.of(0, 1, 4, 10);
		expect(
			[-1, 0, 0.5, 1, 3, 4, 10, 20].map((value) => interval({ axis, value }))
		).toEqual([0, 0, 0, 1, 1, 2, 2, 2]);
		expect([...gridPoints({ x: axis, y: Float32Array.of(5, 9) }).xy]).toEqual([
			0, 5, 1, 5, 4, 5, 10, 5, 0, 9, 1, 9, 4, 9, 10, 9,
		]);
	});
	it("interpolates sparse deltas in canonical coordinates and returns to the input scale", () => {
		const field = {
			triangles,
			cells: Uint8Array.of(1, 0, 0, 0),
			offsets: Float32Array.of(4, 0, 0, 0, 0, 0, 0, 0),
		};
		const template: WarpTemplate = {
			x: Float32Array.of(0, 10),
			y: Float32Array.of(0, 10),
			reference,
			organ: field,
			boundary: field,
		};
		const support = reference.map((v) => v * 2);
		const input = Float32Array.of(10, 10, 4, 4, 22, 10);
		const params = {
			template,
			field,
			support,
			input,
			strength: 0.5,
			width: 24,
			height: 24,
		};
		const output = deform(params);
		expect(output[0]).toBeCloseTo(11);
		expect(output[2]).toBeCloseTo(6.56);
		expect([...output.slice(-2)]).toEqual([22, 10]);
		expect(deform({ ...params, strength: 0 })).toBe(input);
		expect(
			deform({ ...params, field: { ...field, cells: new Uint8Array(4) } })
		).toEqual(input);
	});
});
