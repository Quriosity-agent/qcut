// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	cameraTransforms,
	localTransform,
	rigTransforms,
	sceneRig,
	type RigNode,
} from "../qcut-independent-effect/scene-rig.js";
import { rigLens } from "../qcut-independent-effect/head-rig.js";
import { HEAD_RIGS } from "../qcut-independent-effect/head-rig-presets.js";

function node({
	parent,
	x = 0,
	y = 0,
	turn = 0,
	scale = 1,
}: {
	parent?: number;
	x?: number;
	y?: number;
	turn?: number;
	scale?: number;
}): RigNode {
	return {
		parent,
		position: new Float32Array([x, y, 0]),
		rotation: new Float32Array([0, 0, Math.sin(turn / 2), Math.cos(turn / 2)]),
		scale: new Float32Array([scale, 1, 1]),
	};
}
function branch() {
	return new Map([
		[7, node({ x: 17 })],
		[15, node({ parent: 7, x: 2, y: -1, turn: Math.PI / 2, scale: 0.5 })],
		[36, node({ parent: 15, x: 3, y: 5 })],
	]);
}
describe("head accessory hierarchy", () => {
	it("resolves children in the tracked root's local space and keeps the origin out of direction vectors", () => {
		const local = rigTransforms({
			nodes: branch(),
			anchor: 7,
			ids: [36, 15, 7],
		});
		expect(local[0][12]).toBeCloseTo(-3, 5);
		expect(local[0][13]).toBeCloseTo(0.5, 5);
		expect(local[1][12]).toBe(2);
		const rows = cameraTransforms({
			camera: [0, 1, 0, -1, 0, 0, 0, 0, 1, 1, 2, -50],
			local,
		});
		expect(rows[0]).toBeCloseTo(0.5, 5);
		expect(rows[3]).toBeCloseTo(1.5, 5);
		expect(rows[7]).toBeCloseTo(5, 5);
		expect(rows[11]).toBe(-50);
		expect([...rows.slice(-12)]).toEqual([
			0, 1, 0, 1, -1, 0, 0, 2, 0, 0, 1, -50,
		]);
	});
	it("rejects malformed scenes, cycles, disconnected branches and nonfinite cameras", () => {
		expect(() => sceneRig({ bytes: Buffer.alloc(100) })).toThrow();
		const nodes = branch();
		const run = () => rigTransforms({ nodes, anchor: 7, ids: [36] });
		nodes.set(15, node({ parent: 36 }));
		expect(run).toThrow();
		nodes.set(15, node({ parent: 99 }));
		expect(run).toThrow();
		nodes.set(15, node({}));
		expect(run).toThrow();
		expect(() =>
			localTransform({ ...node({}), rotation: new Float32Array(4) })
		).toThrow();
		expect(() =>
			cameraTransforms({ camera: Array(12).fill(Number.NaN), local: [] })
		).toThrow();
	});
	it("matches a 60 degree vertical field of view without distorting the wide camera", () => {
		const vertical = rigLens({ width: 480, height: 640, vertical: true });
		expect(vertical[0]).toBeCloseTo(2.309401, 5);
		expect(vertical[1]).toBeCloseTo(1.732051, 5);
		expect(
			rigLens({ width: 1080, height: 1920, vertical: false })[1]
		).toBeCloseTo(2, 6);
	});
	it("pins each drawable and a depth-only head in the same coordinate system", () => {
		for (const profile of HEAD_RIGS) {
			expect(profile.meshes[0].segments.at(-1)).toMatch(/headModel/);
			if (profile.paint)
				expect(profile.nodes.length).toBeGreaterThanOrEqual(
					profile.meshes.length
				);
			else expect(profile.nodes.length).toBe(profile.meshes.length);
			expect(profile.images.length).toBeGreaterThan(0);
			expect(profile.materials.length).toBeGreaterThan(1);
		}
	});
});
