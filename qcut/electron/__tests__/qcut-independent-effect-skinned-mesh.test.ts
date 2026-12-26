// @vitest-environment node
import { rigidSurface } from "../qcut-independent-effect/face-surface.js";
import { describe, it, expect } from "vitest";
import {
	decodeSkinnedMesh,
	decodeRigidMesh,
	skinVertices,
} from "../qcut-independent-effect/skinned-mesh.js";

function uint(...values: number[]) {
	const bytes = Buffer.alloc(values.length * 4);
	for (const [i, value] of values.entries()) bytes.writeUInt32LE(value, i * 4);
	return bytes;
}

function floats(...values: number[]) {
	const bytes = Buffer.alloc(values.length * 4);
	for (const [i, value] of values.entries()) bytes.writeFloatLE(value, i * 4);
	return bytes;
}

function field(key: number, tag: number, bytes: Buffer) {
	return Buffer.concat([uint(key, bytes.length + 8, 0, tag), bytes]);
}
function object(...fields: Buffer[]) {
	return Buffer.concat([uint(2, fields.length), ...fields]);
}
function matrix(x: number) {
	return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1];
}
function mesh({
	rigid = false,
	joint = 1,
	weight = 0.25,
	index = 2,
	position = 1,
} = {}) {
	const attrs = [
		[0, 0, 3],
		[1, 12, 3],
		[6, 24, 2],
		[4, 32, 4],
		[5, 48, 4],
	];
	if (rigid) attrs.splice(3);
	const attributes = attrs.map(([kind, offset, count]) =>
		Buffer.concat([
			uint(0x904eef68),
			object(
				field(0x015bc5b9, 1, uint(kind)),
				field(0xf62a2538, 3, uint(0, 0)),
				field(0x123b4b4c, 3, uint(offset, 0)),
				field(0xbbbdb541, 3, uint(count, 0))
			),
		])
	);
	const bones = ["A", "B", "C", "D"].map((name) =>
		Buffer.concat([
			uint(0x0d78c0c9),
			object(
				field(0x7c9b0c46, 0, Buffer.concat([uint(1), Buffer.from(name)])),
				field(0xcabe0d16, 10, floats(...matrix(-1)))
			),
		])
	);
	const vertices = [0, 1, 2].flatMap((i) =>
		rigid
			? [position, i, 0, 0, 1, 0, 0, 0]
			: [
					position,
					i,
					0,
					0,
					1,
					0,
					0,
					0,
					0,
					joint,
					2,
					3,
					weight,
					0.25,
					0.25,
					0.25,
				]
	);
	const skin = object(
		field(0x0735ee7c, 34, Buffer.concat([uint(4), ...bones]))
	);
	const surface = object(
		field(0x4b568e0b, 22, Buffer.from([3, 0, 0, 0, 0, 0, 1, 0, index, 0])),
		field(0xe2e0d12d, 3, uint(3, 0))
	);
	const type = 0x7c890592;
	const root = Buffer.concat([
		uint(type),
		object(
			...(rigid ? [] : [field(0x7c9df43a, 2, skin.subarray(4))]),
			field(0xe167a5fc, 34, Buffer.concat([uint(attrs.length), ...attributes])),
			field(
				0xd31fda6a,
				24,
				Buffer.concat([uint(vertices.length), floats(...vertices)])
			),
			field(0xbd8ba9b4, 34, Buffer.concat([uint(1, 0x10e638fc), surface]))
		),
	]);
	return Buffer.concat([
		Buffer.from("%SerializedFormat%@\n"),
		uint(2, 1),
		Buffer.alloc(36),
		uint(1, type, root.length),
		root,
	]);
}

describe("Rigid sticker surfaces", () => {
	it("reuses validated indexed positions without a joint palette", () => {
		const surface = decodeRigidMesh({ bytes: mesh({ rigid: true }) });
		expect(Array.from(surface.positions)).toEqual([1, 0, 0, 1, 1, 0, 1, 2, 0]);
		expect(Array.from(surface.indices)).toEqual([0, 1, 2]);
		expect(surface.uv).toHaveLength(6);
		const { points, indices } = rigidSurface({ bytes: mesh({ rigid: true }) });
		expect(points).toEqual(floats(1, 0, 0, 1, 1, 1, 0, 1, 1, 2, 0, 1));
		expect(indices).toEqual(
			Buffer.from(
				surface.indices.buffer,
				surface.indices.byteOffset,
				surface.indices.byteLength
			)
		);
		expect(surface.normals).toHaveLength(9);
	});
	it("rejects crossed layouts and malformed geometry", () => {
		expect(() => decodeSkinnedMesh({ bytes: mesh({ rigid: true }) })).toThrow();
		expect(() => decodeRigidMesh({ bytes: mesh() })).toThrow();
		for (const bytes of [
			mesh({ rigid: true, index: 3 }),
			mesh({ rigid: true, position: NaN }),
			mesh({ rigid: true }).subarray(0, -4),
		])
			expect(() => decodeRigidMesh({ bytes })).toThrow();
	});
});
describe("Skinned sticker surfaces", () => {
	it("applies inverse bind and all four influences without translating normals", () => {
		const decoded = decodeSkinnedMesh({ bytes: mesh() });
		expect([...decoded.indices]).toEqual([0, 1, 2]);
		const transforms = new Map(
			["A", "B", "C", "D"].map((name, index) => [
				name,
				new Float32Array(matrix(index * 2)),
			])
		);
		const result = skinVertices({ mesh: decoded, transforms });
		expect([...result.positions]).toEqual([3, 0, 0, 3, 1, 0, 3, 2, 0]);
		expect(result.normals).toEqual(decoded.normals);
		expect(decoded.positions[0]).toBe(1);
		transforms.clear();
		expect(() => skinVertices({ mesh: decoded, transforms })).toThrow(
			RangeError
		);
	});
	it.each([
		{ joint: 4 },
		{ joint: 0.5 },
		{ weight: 0.8 },
		{ weight: -0.1 },
		{ index: 3 },
		{ position: Number.NaN },
	])("rejects corrupt attributes or indices %j", (opts) => {
		expect(() => decodeSkinnedMesh({ bytes: mesh(opts) })).toThrow(RangeError);
	});
	it("rejects truncated and trailing records", () => {
		const bytes = mesh();
		for (const bad of [
			bytes.subarray(0, -1),
			Buffer.concat([bytes, uint(0)]),
		]) {
			expect(() => decodeSkinnedMesh({ bytes: bad })).toThrow(RangeError);
		}
	});
});
