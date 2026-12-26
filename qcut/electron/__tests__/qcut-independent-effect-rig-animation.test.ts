// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	sampleRig,
	rigMotion,
	rigClip,
} from "../qcut-independent-effect/rig-animation.js";
import { rigAncestor } from "../qcut-independent-effect/rig-binding.js";
import {
	accessoryFrame,
	ensembleSettings,
} from "../qcut-independent-effect/rig-ensemble.js";
import { HEAD_RIGS } from "../qcut-independent-effect/head-rig-presets.js";

function joint({ parent }: { parent?: number } = {}) {
	return {
		position: new Float32Array(3),
		scale: new Float32Array(3),
		rotation: new Float32Array(4),
		parent,
	};
}
const track = {
	times: new Float32Array([0, 0.5, 2]),
	values: new Float32Array([
		1, 1, 1, 0, 0, 0, 1, 0, 0, 0, 1, 2, 3, 0, 0, 0, -1, 1, 2, 3, 2, 3, 4, 0, 0,
		0.6, 0.8, 4, 5, 6,
	]),
};
function animation() {
	const node = joint();
	const nodes = new Map([[2, node]]);
	const advance = rigMotion({
		nodes,
		controllers: [{ root: 2, clip: 0, targets: [["joint", 2]] }],
		clips: [{ duration: 2, tracks: new Map([["joint", track]]) }],
	});
	return { node, advance };
}
describe("bound accessory animation", () => {
	it("uses the face preroll for the painted texture sequence independently of animator speed", () => {
		const profile = HEAD_RIGS.find((p) => p.layout === "temper");
		if (!profile) throw new Error("Missing sequence rig");
		const [track] = profile.streams;
		expect(
			[0, 1 / 24, 4 / 24, 31 / 24, 35 / 24, 36 / 24, 2].map((seconds) =>
				accessoryFrame({ seconds, track })
			)
		).toEqual([6, 7, 11, 44, 49, 1, 16]);
		expect(
			ensembleSettings({ profile, values: [1, 0.5, 0.5, 1, 0, 1] })
		).toMatchObject({ amount: 8, x: 0, y: 0, size: 1.5, speed: 2.5 });
		expect(profile.paint?.filter((p) => p.sequence)).toHaveLength(1);
	});
	it("interpolates uneven keys with antipodal rotations and clamps at both ends", () => {
		const node = joint();
		sampleRig({ node, track, seconds: -0.5 });
		expect([...node.position]).toEqual([0, 0, 0]);
		sampleRig({ node, track, seconds: 0.25 });
		expect([...node.position]).toEqual([0.5, 1, 1.5]);
		expect([...node.scale]).toEqual([1, 1.5, 2]);
		expect(node.rotation[3]).toBe(1);
		sampleRig({ node, track, seconds: 1.25 });
		expect([...node.position]).toEqual([2.5, 3.5, 4.5]);
		expect(Math.hypot(...node.rotation)).toBeCloseTo(1, 6);
		sampleRig({ node, track, seconds: 9 });
		expect([...node.position]).toEqual([4, 5, 6]);
	});
	it("preserves the bind frame and reproduces absolute seeks including post-seek advance", () => {
		const { node, advance } = animation();
		advance({ seconds: 0.2, delta: 0, speed: 1.5 });
		expect(node.position[0]).toBe(0);
		const second = { seconds: 0.45, delta: 0.25, speed: 1.5 };
		advance(second);
		expect(node.position[0]).toBeCloseTo(
			2 * ((0.45 + 0.131545613) * 1.5 + 0.25),
			5
		);
		const snapshot = node.position.slice();
		advance({ ...second, seconds: 3 });
		advance(second);
		expect(node.position).toEqual(snapshot);
		advance({ seconds: 1.99, delta: 0.025, speed: 1, offsets: [0] });
		expect(node.position[0]).toBeCloseTo(0.03, 5);
	});
	it("resolves the closest controller and rejects cyclic hierarchy and malformed clips", () => {
		const nodes = new Map([
			[4, joint({ parent: 3 })],
			[3, joint({ parent: 2 })],
			[2, joint({ parent: 4 })],
		]);
		expect(rigAncestor({ nodes, key: 4, roots: new Set([2, 3]) })).toBe(3);
		expect(() => rigAncestor({ nodes, key: 4, roots: new Set() })).toThrow(
			RangeError
		);
		expect(() => rigClip({ bytes: Buffer.alloc(64) })).toThrow();
		expect(() =>
			rigMotion({
				nodes,
				clips: [],
				controllers: [{ root: 2, clip: 0, targets: [] }],
			})
		).toThrow(RangeError);
	});
	it("keeps count, shift and speed controls in each pinned script's order", () => {
		const hearts = HEAD_RIGS.find((p) => p.layout === "hearts");
		const tears = HEAD_RIGS.find((p) => p.layout === "laugh");
		if (!hearts || !tears) throw new Error("Missing animated scene");
		expect(ensembleSettings({ profile: hearts, values: [] })).toMatchObject({
			amount: 6,
			x: 0,
			y: 0,
			size: 1,
			speed: 1.5,
		});
		expect(
			ensembleSettings({ profile: hearts, values: [1, 0, 1, 1, 0.2, 0] })
		).toMatchObject({
			amount: 12,
			x: -2,
			y: 2,
			size: 2,
			filter: 0.2,
			speed: 0.5,
		});
		expect(ensembleSettings({ profile: tears, values: [] })).toMatchObject({
			x: 2,
			y: 0,
			filter: 0.25,
			speed: 1.1,
		});
		expect(
			ensembleSettings({ profile: tears, values: [0, 1, 0.5, 0, 1] })
		).toMatchObject({ x: 0, y: 2, size: 1.5, filter: 0, speed: 2.5 });
	});
});
