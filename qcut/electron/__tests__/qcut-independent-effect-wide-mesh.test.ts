// @vitest-environment node
import { describe, expect, it } from "vitest";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";

function mesh({
	vertices,
	wide = false,
	trim = 0,
	instances,
}: {
	vertices: number;
	wide?: boolean;
	trim?: number;
	instances?: number;
}) {
	const graph = layerGraph({ width: 16, height: 16 });
	const points = Buffer.alloc(vertices * 16);
	const indices = Buffer.alloc((wide ? 12 : 6) - trim);
	graph.stage({
		geometry: { points, indices, indexBytes: wide ? 4 : undefined, instances },
		vertex: "v",
		source: "f",
		inputs: {},
		uniforms: {},
	});
	expect(graph.geometry[0]).toBe(points);
	expect(graph.geometry[1]).toBe(indices);
	return graph.passes[0].mesh;
}
describe("batched surface index width", () => {
	it("keeps 16-bit indices while every vertex fits", () => {
		expect(mesh({ vertices: 65536 })).toEqual({ vertices: 65536, indices: 3 });
	});
	it("marks large triangle buffers explicitly", () => {
		for (const vertices of [65537, 152468, 262144]) {
			expect(mesh({ vertices, wide: true })).toEqual({
				vertices,
				indices: 3,
				indexBytes: 4,
			});
		}
	});
	it("rejects ambiguous, torn or over-budget geometry", () => {
		for (const args of [
			{ vertices: 65537 },
			{ vertices: 65536, wide: true },
			{ vertices: 262145, wide: true },
			{ vertices: 65537, wide: true, trim: 1 },
			{ vertices: 65537, wide: true, instances: 2 },
		]) {
			expect(() => mesh(args)).toThrow(RangeError);
		}
	});
});
