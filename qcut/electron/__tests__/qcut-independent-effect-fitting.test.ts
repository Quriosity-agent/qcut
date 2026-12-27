// @vitest-environment node
import { describe, expect, it } from "vitest";
import { FITTED_FACES } from "../qcut-independent-effect/face-fit-presets.js";
import {
	fitGeometry,
	fittedGraph,
} from "../qcut-independent-effect/face-fit.js";
import {
	decodeFitting,
	fitSurface,
	fitVertices,
	mouthSurface,
} from "../qcut-independent-effect/fitting-stream.js";
import {
	faceSlots,
	meshLayout,
	vertexCount,
} from "../qcut-independent-effect/tint-surface.js";

const meshBytes = meshLayout({ crowd: true }).packetBytes;
const start = meshBytes + 4 * faceSlots;
const bytesPerVertex = fitSurface.width * 4;
const length = start + fitVertices * bytesPerVertex;

function packet({ count = 1 }: { count?: number } = {}) {
	const bytes = Buffer.alloc(length);
	if (!count) return bytes;
	bytes.writeFloatLE(count);
	for (let slot = 0; slot < count; slot++) {
		bytes.writeFloatLE(20 + slot, 4 + slot * vertexCount * 8);
		bytes.writeFloatLE(slot % 2, meshBytes + 4 * slot);
	}
	for (let i = start; i < length; i += bytesPerVertex)
		bytes.writeFloatLE(10, i + 12);
	return bytes;
}
describe("bounded fitted face transport", () => {
	it("preserves each active mouth and a single homogeneous mesh", () => {
		for (const count of [1, 2, faceSlots]) {
			const bytes = packet({ count });
			const face = decodeFitting({ bytes });
			expect(face?.points).toHaveLength(count * vertexCount);
			expect(face?.points.at((count - 1) * vertexCount)?.x).toBe(19 + count);
			expect(face?.fitted.positions.length).toBe(1463 * 16);
			expect(face?.fitted.positions.readFloatLE(12)).toBe(10);
			expect(face?.fitted.mouth.length).toBe(mouthSurface.width * 4);
			expect(
				face?.fitted.mouth.readFloatLE(meshBytes - 4 + (count - 1) * 4)
			).toBe((count - 1) % 2);
			expect(
				Math.max(fitSurface.width, fitSurface.height, mouthSurface.width)
			).toBeLessThanOrEqual(4096);
		}
	});
	it("rejects incomplete, stale and non-contiguous data", () => {
		expect(decodeFitting({ bytes: packet({ count: 0 }) })).toBeNull();
		for (const bytes of [Buffer.alloc(length - 1), Buffer.alloc(length + 1)])
			expect(() => decodeFitting({ bytes })).toThrow("size");
		const stale = packet({ count: 0 });
		stale.writeFloatLE(1, start);
		expect(() => decodeFitting({ bytes: stale })).toThrow("Inactive");
		const ghost = packet();
		ghost.writeFloatLE(1, meshBytes + 4);
		expect(() => decodeFitting({ bytes: ghost })).toThrow("mouth");
		const orphan = packet();
		orphan.writeFloatLE(1, 4 + vertexCount * 8);
		expect(() => decodeFitting({ bytes: orphan })).toThrow("inactive");
	});
	it("bounds mouth flags, depth and all position components", () => {
		for (const value of [NaN, Infinity, -Infinity, 65537, -65537]) {
			const bytes = packet();
			bytes.writeFloatLE(value, length - 8);
			expect(() => decodeFitting({ bytes })).toThrow("coordinate");
		}
		for (const value of [NaN, -1, 0.5, 2]) {
			const bytes = packet();
			bytes.writeFloatLE(value, meshBytes);
			expect(() => decodeFitting({ bytes })).toThrow("mouth");
		}
		for (const depth of [-1, 0]) {
			const bytes = packet();
			bytes.writeFloatLE(depth, start + 12);
			expect(() => decodeFitting({ bytes })).toThrow("coordinate");
		}
	});
});

const canvas = { width: 480, height: 640 };
const geometry = {
	points: Buffer.alloc(48),
	indices: Buffer.from([0, 0, 1, 0, 2, 0]),
};
const lips = { geometry, images: [Buffer.alloc(0), Buffer.alloc(0)] };
const [blood, hand] = FITTED_FACES;
describe("typed fitted face scenes", () => {
	it("distinguishes omitted intensity from the explicit default and endpoints", () => {
		for (const [control, lip, sticker] of [
			[undefined, 0, 1],
			[0, 0, 0],
			[0.5, 0.4, 0.5],
			[1, 0.8, 1],
		] as const) {
			const { passes } = fittedGraph({
				...canvas,
				profile: blood,
				values: [control],
				geometry,
				lips,
			});
			expect(passes).toHaveLength(6);
			expect(passes[0].uniforms).toMatchObject({ intensity: lip });
			expect(passes[0].inputs).toMatchObject({
				surface: -3,
				opened: -4,
				closed: -5,
			});
			expect(passes[0].vertex).toContain("flat out int openMouth;");
			expect(passes[0].vertex).toContain("openMouth=int(unpackCoord");
			expect(passes[2].inputs).toEqual({ scene: 2 });
			expect(passes[3].inputs).toEqual({ surface: -1, art: -2 });
			expect(passes[4].uniforms).toEqual({ opacity: sticker });
			expect(passes[5].inputs).toEqual({ scene: 5, original: 0 });
		}
	});
	it("preserves both edge passes even without a makeup image", () => {
		const { passes } = fittedGraph({
			...canvas,
			profile: hand,
			geometry,
			values: [0],
		});
		expect(passes).toHaveLength(4);
		expect(passes[0].inputs).toEqual({ scene: 0 });
		expect(passes[2].uniforms).toEqual({ opacity: 0 });
		expect(passes[3].inputs).toEqual({ scene: 3, original: 0 });
	});
	it("rejects unsupported layouts, geometry and controls", () => {
		for (const value of [NaN, -0.01, 1.01, Infinity]) {
			expect(() =>
				fittedGraph({ ...canvas, profile: hand, geometry, values: [value] })
			).toThrow(RangeError);
		}
		expect(() =>
			fittedGraph({ ...canvas, profile: blood, geometry, values: [] })
		).toThrow("lip artwork");
		expect(() =>
			fittedGraph({ ...canvas, profile: hand, geometry, lips, values: [] })
		).toThrow("lip artwork");
		expect(() => fitGeometry({ bytes: Buffer.alloc(128) })).toThrow("mesh");
	});
});
