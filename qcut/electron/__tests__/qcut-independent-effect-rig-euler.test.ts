// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	rigMotion,
	sampleRig,
} from "../qcut-independent-effect/rig-animation.js";
import { bloomSizes } from "../qcut-independent-effect/face-festive-bloom.js";
import {
	gemMesh,
	treeAtlas,
} from "../qcut-independent-effect/face-festive-tree-material.js";
import { HOLIDAY_TREE } from "../qcut-independent-effect/face-festive-tree-preset.js";
import { festiveAssets } from "../qcut-independent-effect/face-festive.js";
import {
	animatedVertex,
	tangentVertex,
} from "../qcut-independent-effect/rig-batch.js";

function turn() {
	return {
		node: {
			position: new Float32Array([5, 6, 7]),
			scale: new Float32Array([1, 2, 3]),
			rotation: new Float32Array(4),
		},
		track: {
			times: new Float32Array([0, 2]),
			values: new Float32Array([0, 0, 0, 0, 360, 0]),
			eulerAxis: 1 as const,
		},
	};
}
describe("single axis prop clips", () => {
	it("preserves complete turns and bind translations and scales", () => {
		const { node, track } = turn();
		sampleRig({ node, track, seconds: 1 });
		expect(node.rotation[1]).toBe(1);
		expect(node.rotation[3]).toBeCloseTo(0);
		expect([...node.position]).toEqual([5, 6, 7]);
		expect([...node.scale]).toEqual([1, 2, 3]);
		sampleRig({ node, track, seconds: 4 });
		expect(node.rotation[3]).toBe(-1);
	});
	it("seeks each animator at its own duration without a second frame advance", () => {
		const { node, track } = turn();
		const advance = rigMotion({
			nodes: new Map([[1, node]]),
			controllers: [{ clip: 0, root: 1, targets: [["", 1]] }],
			clips: [{ duration: 2, tracks: new Map([["", track]]) }],
		});
		for (const seconds of [0.5, 4.5, 2.5]) {
			advance({ seconds, delta: 0.5, speed: 1, offsets: [0], seekOnly: true });
			expect(node.rotation[1]).toBeCloseTo(Math.SQRT1_2);
			expect(node.rotation[3]).toBeCloseTo(Math.SQRT1_2);
		}
	});
	it("keeps the authored rigid tangents independent of screen derivatives", () => {
		const shader = tangentVertex({ vertex: animatedVertex({ rows: 6 }) });
		expect(shader).toContain("mat3(model)*triple(i+8)");
		expect(shader).toContain("mat3(model)*triple(i+11)");
		expect(shader).not.toContain("dFdx");
	});
});
describe("holiday tree", () => {
	it("uses the captured half resolution pyramid, including odd images", () => {
		const levels = bloomSizes({ width: 481, height: 641, diffusion: 5.4 });
		expect(levels.sizes).toEqual([
			{ width: 240, height: 320 },
			{ width: 120, height: 160 },
			{ width: 60, height: 80 },
		]);
		expect(levels.scale).toBeCloseTo(1.22193, 5);
		expect(bloomSizes({ width: 1, height: 1, diffusion: 0 }).sizes).toEqual([
			{ width: 1, height: 1 },
		]);
		expect(() => bloomSizes({ width: -1, height: 1, diffusion: 0 })).toThrow();
	});
	it("packs maps without changing layer indices when sorting by size", () => {
		const images = Array.from({ length: 17 }, (_, i) => ({
			width: i + 1,
			height: i + 1,
		}));
		const decoded = images.map(({ width, height }, i) =>
			Buffer.alloc(width * height * 4, i + 1)
		);
		const atlas = treeAtlas({ images, decoded });
		expect(atlas.pixels[0]).toBe(17);
		expect(atlas.pixels[17 * 4]).toBe(16);
		expect(atlas.sampler).toContain("if(i==17)tile=vec3(0.,0.,17.);");
		expect(() => treeAtlas({ images, decoded: decoded.slice(1) })).toThrow();
		expect(() => gemMesh({ mesh: Buffer.alloc(64) })).toThrow();
	});
	it("rejects a missing light map or detached node before starting a session", async () => {
		expect(HOLIDAY_TREE.anchor).toBe(16);
		expect(HOLIDAY_TREE.nodes).toHaveLength(18);
		expect(HOLIDAY_TREE.materials).toHaveLength(6);
		await expect(
			festiveAssets({
				profile: { ...HOLIDAY_TREE, images: HOLIDAY_TREE.images.slice(1) },
			})
		).resolves.toBeUndefined();
		await expect(
			festiveAssets({ profile: { ...HOLIDAY_TREE, nodes: [] } })
		).resolves.toBeUndefined();
	});
});
