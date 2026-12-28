import { describe, expect, it } from "vitest";
import { fitVertices } from "../qcut-independent-effect/fitting-stream.js";
import {
	lightingSurface,
	litSurface,
	reflectionValues,
} from "../qcut-independent-effect/face-gloss-material.js";
import { TEARS_PROFILE } from "../qcut-independent-effect/face-gloss-tears.js";
import { SCAR_PROFILE } from "../qcut-independent-effect/face-gloss-scar.js";
import { glossAssets } from "../qcut-independent-effect/face-gloss.js";

function material({ exposure = 1.25 }: { exposure?: number } = {}) {
	const fields = {
		uRotation: 0.25,
		uEnvRotate: -0.125,
		uNormalIntensity: 0.5,
		uEnviromentNormalInt: 0.75,
		uOpacity: 0.875,
		uEnvExposure: exposure,
	};
	return Buffer.concat(
		Object.entries(fields).map(([key, value]) => {
			const data = Buffer.alloc(8);
			data.writeDoubleLE(value);
			return Buffer.concat([
				Buffer.from(key),
				Buffer.from("004798ae05000000", "hex"),
				data,
			]);
		})
	);
}
function geometry({ ids = [0, 1, 2] }: { ids?: number[] } = {}) {
	return {
		points: Buffer.alloc(3 * 16),
		indices: Buffer.from(Uint16Array.from(ids).buffer),
	};
}
describe("Fitted reflective makeup", () => {
	it("resolves independent camera and environment rotations", () => {
		expect(reflectionValues({ bytes: material() })).toEqual({
			rotation: 0.125,
			normalScale: 0.375,
			amount: 0.875,
			exposure: 1.25,
		});
	});
	it("rejects ambiguous, partial and non-finite material records", () => {
		const bytes = material();
		for (const invalid of [
			Buffer.concat([bytes, bytes]),
			bytes.subarray(0, -1),
			material({ exposure: Number.NaN }),
			material({ exposure: 9 }),
		])
			expect(() => reflectionValues({ bytes: invalid })).toThrow(/reflection/);
	});
	it("computes normals in the camera frame and clears stale highlights on loss", () => {
		const shade = lightingSurface({
			geometry: geometry(),
			width: 480,
			height: 640,
		});
		const positions = Buffer.alloc(fitVertices * 16);
		for (const index of [0, 1, 2]) positions.writeFloatLE(1, 16 * index + 12);
		positions.writeFloatLE(1, 16);
		positions.writeFloatLE(1, 36);
		const pixels = shade({ positions });
		expect(pixels.length).toBe(litSurface.width * litSurface.height * 4);
		for (const index of [0, 1, 2])
			expect(pixels.readFloatLE(index * 32 + 24)).toBeCloseTo(
				0.75 / 1.9988246 ** 2
			);
		expect(shade({}).every((value) => value === 0)).toBe(true);
		expect(() => shade({ positions: positions.subarray(0, -1) })).toThrow(
			/vertex count/
		);
	});
	it("rejects partial triangles and references outside the tracked surface", () => {
		for (const ids of [
			[0, 1],
			[0, 1, fitVertices],
		])
			expect(() =>
				lightingSurface({
					geometry: geometry({ ids }),
					width: 480,
					height: 640,
				})
			).toThrow();
	});
	it("binds the sealed eye mask separately and keeps animated maps synchronized", () => {
		expect(TEARS_PROFILE.coverage?.sha256).not.toBe(TEARS_PROFILE.mesh.sha256);
		expect(TEARS_PROFILE.streams).toHaveLength(3);
		for (const stream of TEARS_PROFILE.streams)
			expect(stream).toMatchObject({
				fps: 30,
				hold: true,
				rgbaAlpha: true,
				strips: [{ startIndex: 1, frames: 40, width: 500, height: 500 }],
			});
		expect(SCAR_PROFILE.layers).toHaveLength(3);
		expect(SCAR_PROFILE.streams).toEqual([]);
	});
	it("requires all layer inputs before model startup", async () => {
		await expect(
			glossAssets({ profile: { ...TEARS_PROFILE, coverage: undefined } })
		).resolves.toBeUndefined();
		await expect(
			glossAssets({ profile: { ...SCAR_PROFILE, pupils: [] } })
		).resolves.toBeUndefined();
	});
});
