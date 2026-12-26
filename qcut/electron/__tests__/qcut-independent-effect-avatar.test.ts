// @vitest-environment node
import { describe, it, expect } from "vitest";
import { decodeAvatar } from "../qcut-independent-effect/avatar-stream.js";
import { AVATAR_PROFILES } from "../qcut-independent-effect/avatar-presets.js";
import {
	avatarTransforms,
	avatarExpressions,
} from "../qcut-independent-effect/avatar-scene.js";
import {
	avatarImage,
	avatarLighting,
} from "../qcut-independent-effect/avatar-material.js";
import {
	avatarMesh,
	avatarPart,
	expressionDefaults,
	vertexStride,
} from "../qcut-independent-effect/avatar-mesh.js";
import { layerGraph } from "../qcut-independent-effect/layer-composition.js";

function packet({ state = 2, depth = -12, weight = 0.4 } = {}) {
	const bytes = Buffer.alloc(65 * 4);
	bytes.writeFloatLE(state);
	bytes.writeFloatLE(1, 4);
	bytes.writeFloatLE(1, 24);
	bytes.writeFloatLE(1, 36);
	bytes.writeFloatLE(depth, 48);
	bytes.writeFloatLE(weight, 52);
	return bytes;
}
function expression({ name, value }: { name: string; value: number }) {
	const key = Buffer.from("\0\0" + name);
	key.writeUInt16LE(name.length);
	const field = Buffer.alloc(16);
	field.writeUInt32LE(5, 4);
	field.writeDoubleLE(value, 8);
	return Buffer.concat([key, field]);
}
describe("expression-driven avatars", () => {
	it("distinguishes empty frames, acquisition and tracked poses", () => {
		expect(decodeAvatar({ bytes: Buffer.alloc(260) })).toBeNull();
		const acquired = decodeAvatar({ bytes: packet({ state: 1 }) });
		expect(acquired?.acquired).toBe(true);
		expect(acquired?.camera).toHaveLength(12);
		expect(acquired?.camera[11]).toBe(-12);
		expect(acquired?.expressions).toHaveLength(52);
		expect(acquired?.expressions[0]).toBeCloseTo(0.4);
		expect(decodeAvatar({ bytes: packet() })?.acquired).toBe(false);
	});
	it.each(
		[
			Buffer.alloc(259),
			Buffer.alloc(261),
			packet({ state: 0 }),
			packet({ state: 3 }),
			packet({ depth: 0 }),
			packet({ weight: NaN }),
			packet({ weight: 9 }),
		].map((bytes) => ({ bytes }))
	)("rejects malformed or inconsistent observation %#", ({ bytes }) => {
		expect(() => decodeAvatar({ bytes })).toThrow();
	});
	it("holds the last tracked pose on reacquisition only for delayed rigs", () => {
		const initial = Float32Array.of(0.25),
			first = Float32Array.of(0.8),
			second = Float32Array.of(0.75);
		const update = avatarExpressions({ initial, direct: false });
		expect(update({ acquired: true, expressions: first })).toBe(initial);
		expect(update({ acquired: false, expressions: second })).toBe(second);
		expect(update({ acquired: true, expressions: first })).toBe(second);
		const direct = avatarExpressions({ initial, direct: true });
		expect(direct({ acquired: true, expressions: first })).toBe(first);
	});
	it("reads only recognized channels and rejects invalid defaults", () => {
		const scene = Buffer.concat([
			expression({ name: "other", value: 1 }),
			expression({ name: "eyeLookDown_L", value: 0.5 }),
			expression({ name: "tongueOut", value: 0.45 }),
		]);
		const { active, values } = expressionDefaults({ scene });
		expect([...active]).toEqual([0, 51]);
		expect(values[0]).toBe(0.5);
		expect(values[51]).toBeCloseTo(0.45);
		expect(() =>
			expressionDefaults({
				scene: expression({ name: "tongueOut", value: Infinity }),
			})
		).toThrow();
		expect(() =>
			expressionDefaults({ scene: scene.subarray(0, scene.length - 1) })
		).toThrow();
	});
	it.each(
		AVATAR_PROFILES
	)("preserves surface order, calibration and pinned files for $name", (profile) => {
		const camera = [1, 0, 0, 0, 1, 0, 0, 0, 1, 2, 1, -13];
		for (const size of [0, 0.5, 1]) {
			const all = avatarTransforms({ profile, camera, size });
			const scale =
				profile.scale[0] + size * (profile.scale[1] - profile.scale[0]);
			expect(all.length).toBe(profile.parts.length * 12);
			for (const [i, part] of profile.parts.entries()) {
				const block = all.slice(12 * i, 12 * i + 12);
				for (let row = 0; row < 3; row++) {
					expect(Math.hypot(...block.slice(4 * row, 4 * row + 3))).toBeCloseTo(
						scale,
						6
					);
					expect(block[4 * row + 3]).toBeCloseTo(
						camera[row + 9] +
							profile.translation[row] +
							scale * (part.offset?.[row] ?? 0),
						6
					);
				}
				expect(part.maps).toHaveLength(profile.shading === "unlit" ? 1 : 3);
				for (const pin of [
					profile.scene,
					profile.fragment,
					part.material,
					part.mesh,
					part.companion,
					...part.maps,
				]) {
					if (!pin) continue;
					expect(pin[0]).not.toMatch(/^\/|\.\./);
					expect(pin[1]).toBeGreaterThan(0);
					expect(pin[2]).toMatch(/^[a-f0-9]{64}$/);
				}
			}
		}
	});
	it("orders a turned camera after local pitch and offset", () => {
		const profile = {
			...AVATAR_PROFILES[0],
			scale: [1, 2] as const,
			translation: [0, 2, 0] as const,
			parts: [
				{
					...AVATAR_PROFILES[0].parts[0],
					pitch: 90,
					yaw: 0,
					offset: [1, 0, -1] as const,
				},
			],
		};
		const t = avatarTransforms({
			profile,
			camera: [0, 0, 1, 0, 1, 0, -1, 0, 0, 3, 1, -16],
			size: 1,
		});
		expect(t.map((x) => Math.round(x) + 0)).toEqual([
			0, 2, 0, 1, 0, 0, -2, 3, -2, 0, 0, -18,
		]);
	});
	it("checks the embedded image header and payload length", () => {
		const png = Buffer.from("89504e470d0a1a0a0000000d", "hex");
		expect(avatarImage({ bytes: png })).toBe(png);
		const envelope = Buffer.alloc(56);
		envelope.write("%SerializedFormat%@\n");
		envelope.writeUInt32LE(0x6d26b879, 44);
		envelope.writeUInt32LE(2, 48);
		envelope.writeUInt32LE(png.length, 52);
		const bytes = Buffer.concat([envelope, png]);
		expect(avatarImage({ bytes })).toEqual(png);
		expect(() => avatarImage({ bytes: bytes.subarray(0, -1) })).toThrow();
		bytes[44] = 0;
		expect(() => avatarImage({ bytes })).toThrow();
		expect(() => avatarImage({ bytes: Buffer.alloc(18) })).toThrow();
	});
	it("fails closed for invalid geometry and lighting", () => {
		expect(() =>
			avatarPart({ file: Buffer.alloc(32), active: new Set() })
		).toThrow();
		expect(() => avatarMesh({ parts: [] })).toThrow();
		expect(() => avatarLighting({ material: Buffer.alloc(10) })).toThrow();
	});
	it("packs separate surfaces and sparse deltas without crossing vertices", () => {
		const surface = {
			positions: Float32Array.of(1, 2, 3, 4, 5, 6, 7, 8, 9),
			normals: new Float32Array(9),
			uv: new Float32Array(6),
			indices: Uint16Array.of(0, 1, 2),
			vertices: new Float32Array(36),
			attr: {
				stride: 12,
				position: 0,
				normal: 3,
				tangent: 6,
				uv: 10,
				skin: null,
			},
			n: 3,
			field: () => Buffer.alloc(0),
		};
		const morphs = [
			{
				key: 7,
				ids: Uint16Array.of(1),
				deltas: Float32Array.of(1, 2, 3, 4, 5, 6),
			},
		];
		const { pixels, geometry } = avatarMesh({
			parts: [
				{ surface, morphs },
				{ surface, morphs: [] },
			],
		});
		const first = 6 * vertexStride;
		expect(pixels.readFloatLE((vertexStride + 9) * 4)).toBe(first);
		expect(pixels.readFloatLE((vertexStride + 10) * 4)).toBe(1);
		expect(
			[0, 1, 2, 3].map((i) => pixels.readFloatLE((first + i) * 4))
		).toEqual([7, 1, 2, 3]);
		expect(geometry.points.readFloatLE(16 * 3 + 12)).toBe(1);
		expect(geometry.indices.readUInt16LE(6)).toBe(3);
		const graph = layerGraph({ width: 64, height: 64 });
		graph.stage({
			geometry,
			inputs: {},
			uniforms: {},
			vertex: "test",
			source: "test",
			depthClear: "transparent-msaa2",
		});
		expect(graph.passes[0].depthClear).toBe("transparent-msaa2");
		expect(() =>
			graph.stage({
				inputs: {},
				uniforms: {},
				source: "test",
				depthClear: "transparent-msaa2",
			})
		).toThrow();
	});
});
