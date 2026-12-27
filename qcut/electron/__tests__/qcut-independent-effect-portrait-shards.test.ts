// @vitest-environment node
import { describe, expect, it } from "vitest";
import { shardMesh } from "../qcut-independent-effect/portrait-shard-mesh.js";
import {
	shardPose,
	shardsGraph,
} from "../qcut-independent-effect/portrait-shards.js";
import { PORTRAIT_SHARDS } from "../qcut-independent-effect/portrait-shards-presets.js";
import { matteOptions } from "../qcut-independent-effect/vision-capture.js";

function triangle() {
	const end = 12 + 3 * 29 * 4;
	const mesh = Buffer.alloc(end + 18);
	Buffer.from("6e587acf18000000", "hex").copy(mesh);
	mesh.writeUInt32LE(3 * 29, 8);
	for (const [j, [x, y]] of [
		[-1, 0],
		[1, 0],
		[0, 1],
	].entries()) {
		const values = [
			x,
			y,
			0,
			0.5 + x / 10,
			0.5 + y / 10,
			0.5 / 1024,
			1 - 0.5 / 360,
			0,
			1,
			0,
			1,
		];
		for (const [k, value] of values.entries())
			mesh.writeFloatLE(value, 12 + j * 116 + 4 * k);
	}
	Buffer.from("5f2c286b16000000", "hex").copy(mesh, end);
	mesh.writeUInt32LE(3, end + 8);
	mesh.writeUInt16LE(1, end + 14);
	mesh.writeUInt16LE(2, end + 16);
	return mesh;
}
function poseTexture() {
	const bytes = Buffer.alloc(12 + 1024 * 360 * 8);
	bytes.writeUInt32LE(1024);
	bytes.writeUInt32LE(360, 4);
	bytes.writeUInt32LE(3, 8);
	return bytes;
}

describe("shattered portrait", () => {
	it("registers both pose textures alongside a single matte, mesh and two clocks", () => {
		const [profile] = PORTRAIT_SHARDS;
		expect(profile.effectId).toBe("7399499231557422371");
		expect(matteOptions({ profile })).toEqual({
			backend: "portrait",
			short: 128,
		});
		expect(profile.poses).toHaveLength(2);
		expect(profile.shaders).toHaveLength(5);
		for (const asset of [
			profile.script,
			profile.controller,
			profile.mesh,
			...profile.poses,
			...profile.shaders,
		]) {
			expect(asset.sha256).toMatch(/^[a-f0-9]{64}$/);
			expect(asset.size).toBeGreaterThan(0);
		}
		expect([
			profile.defaultValue,
			profile.secondaryDefault,
			profile.extraControls[0].defaultValue,
		]).toEqual([0.1, 0.95, 0]);
	});
	it("samples the outbound and return curves with a minimum 2.8-second window", () => {
		const settings = { duration: 2, values: [0.1, 0.95, 0] };
		expect(shardPose({ ...settings, seconds: 0 })).toMatchObject({
			frame: 0,
			opacity: 0,
			shiftIndex: 0,
		});
		const next = shardPose({ ...settings, seconds: 0.25 });
		expect(next.frame).toBe(29);
		expect(next.blur).toBeCloseTo(1.785714);
		expect(next.scale).toBeCloseTo(0.98516);
		expect(shardPose({ ...settings, seconds: 0.5 }).shiftIndex).toBe(16);
		expect(shardPose({ ...settings, seconds: 2.8 })).toMatchObject({
			frame: 0,
			opacity: 0,
		});
		expect(
			shardPose({ ...settings, seconds: 0.25, values: [0.1, 0.95, 1] })
		).toEqual(shardPose({ ...settings, seconds: 0.5 }));
		expect(shardPose({ ...settings, seconds: 1, duration: 6 }).frame).toBe(
			shardPose({ ...settings, seconds: 0.5, duration: 3 }).frame
		);
		expect(() => shardPose({ ...settings, seconds: -1 })).toThrow();
		expect(() =>
			shardPose({ ...settings, seconds: 1, values: [Infinity] })
		).toThrow();
	});
	it("streams one pose at a time, hides missing shards and replays an earlier frame", () => {
		const position = poseTexture(),
			rotation = poseTexture();
		position.writeUInt16LE(0x3c00, 12);
		const second = 12 + 1024 * 3 * 8;
		for (const k of [0, 2, 4]) position.writeUInt16LE(0x7e00, second + k);
		const { data, update, geometry } = shardMesh({
			mesh: triangle(),
			poses: [position, rotation],
		});
		expect(geometry.points.length).toBe(3 * 16);
		expect(data.bytes.length).toBeLessThan(100_000);
		update({ frame: 0 });
		expect(data.slots[0]).toBe(1);
		update({ frame: 1 });
		expect(data.slots[0]).toBeGreaterThan(90);
		expect(data.slots.every(Number.isFinite)).toBe(true);
		update({ frame: 0 });
		expect(data.slots[0]).toBe(1);
		for (const frame of [-1, 120, 0.5, NaN])
			expect(() => update({ frame })).toThrow();
	});
	it("rejects incomplete geometry, indices, pose headers and out-of-grid UVs", () => {
		const pose = poseTexture(),
			poses = [pose, pose];
		expect(() => shardMesh({})).toThrow();
		expect(() => shardMesh({ mesh: triangle(), poses: [pose] })).toThrow();
		expect(() =>
			shardMesh({ mesh: triangle(), poses: [pose, pose.subarray(20)] })
		).toThrow();
		const badIndex = triangle();
		badIndex.writeUInt16LE(3, badIndex.length - 2);
		expect(() => shardMesh({ mesh: badIndex, poses })).toThrow();
		const badColumn = triangle();
		badColumn.writeFloatLE(1, 12 + 5 * 4);
		expect(() => shardMesh({ mesh: badColumn, poses })).toThrow();
		expect(() =>
			shardsGraph({ width: 128, height: 224, values: [], shaders: [] })
		).toThrow();
	});
});
