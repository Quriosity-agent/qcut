import { coatVertex } from "../qcut-independent-effect/face-festive-fur.js";
import { describe, expect, it } from "vitest";
import {
	decodeExpressionCamera,
	expressionBytes,
} from "../qcut-independent-effect/expression-stream.js";
import {
	CAMERA_BYTES,
	LANDMARK_BYTES,
} from "../qcut-independent-effect/effect-landmarks.js";
import {
	fitVertices,
	fittingBytes,
} from "../qcut-independent-effect/fitting-stream.js";
import { rigLighting } from "../qcut-independent-effect/rig-optics.js";
import { festiveAssets } from "../qcut-independent-effect/face-festive.js";
import { hatColor } from "../qcut-independent-effect/face-festive-hat.js";
import { WINTER_HAT } from "../qcut-independent-effect/face-festive-hat-preset.js";
import { NEW_YEAR_LOOK } from "../qcut-independent-effect/face-festive-new-year.js";

function pairedFrame() {
	const bytes = Buffer.alloc(expressionBytes + 2 * CAMERA_BYTES);
	bytes.writeFloatLE(1);
	bytes.writeFloatLE(1, fittingBytes);
	for (let i = 0; i < fitVertices; i++)
		bytes.writeFloatLE(1, fittingBytes - 4 - i * 16);
	bytes.writeFloatLE(-1, expressionBytes - 48);
	for (const start of [expressionBytes, expressionBytes + CAMERA_BYTES]) {
		bytes.writeFloatLE(1, start);
		bytes.writeFloatLE(385, start + 4);
		bytes.writeFloatLE(1, start + LANDMARK_BYTES);
		bytes.writeFloatLE(
			start === expressionBytes ? -40 : -12,
			start + CAMERA_BYTES - 4
		);
	}
	return bytes;
}
function light({ key, value }: { key: string; value: number }) {
	const bytes = Buffer.alloc(2 + key.length + 16);
	bytes.writeUInt16LE(key.length);
	bytes.write(key, 2);
	bytes.writeUInt32LE(5, 6 + key.length);
	bytes.writeDoubleLE(value, 10 + key.length);
	return bytes;
}
describe("festive capture", () => {
	it("shares one subject across distinct cameras without shifting the makeup surface", () => {
		const bytes = pairedFrame();
		const pose = decodeExpressionCamera({ bytes, paired: true });
		expect(pose?.points).toHaveLength(248);
		expect(pose?.landmarks?.[0].x).toBe(385);
		expect(pose?.camera?.[11]).toBe(-40);
		expect(pose?.overlayCamera?.[11]).toBe(-12);
		expect(() => decodeExpressionCamera({ bytes })).toThrow();
		expect(
			decodeExpressionCamera({ bytes: bytes.fill(0), paired: true })
		).toBeNull();
	});
	it("rejects shifted landmarks and invalid or truncated overlay packets", () => {
		const bytes = pairedFrame();
		bytes.writeFloatLE(10, expressionBytes + CAMERA_BYTES + 4);
		expect(() => decodeExpressionCamera({ bytes, paired: true })).toThrow(
			"overlay subject"
		);
		const corrupt = pairedFrame();
		corrupt.writeFloatLE(Number.NaN, corrupt.length - 4);
		expect(() =>
			decodeExpressionCamera({ bytes: corrupt, paired: true })
		).toThrow();
		expect(() =>
			decodeExpressionCamera({ bytes: bytes.subarray(0, -1), paired: true })
		).toThrow();
	});
	it("uses the exact material property even when a longer key has the same prefix", () => {
		const material = Buffer.concat([
			light({ key: "u_FurThickness_B2T", value: 0.3 }),
			light({ key: "u_FurThickness", value: 0.41 }),
		]);
		expect(rigLighting({ material, keys: ["FurThickness"] })).toEqual({
			u_FurThickness: 0.41,
		});
		expect(() => rigLighting({ material, keys: ["FurThickness_B"] })).toThrow();
	});
	it("decodes the position-bound color on both hat shells and leaves the ears on normals", () => {
		const hat = coatVertex({ rows: 174, viewZ: 41.9002, trim: true });
		expect(hat).toContain("encoded=p.xyz*2.-1.");
		expect(hat).toContain("dot(encoded,encoded)>0.");
		expect(hat).toContain("normalize(normalMatrix*encoded)");
		expect(hat).toContain("normalize(mix(n,axis,u_ColorDirFactor))");
		expect(hat).not.toContain("coatIndex==0?u_ColorDirFactor");
		const ears = coatVertex({ rows: 24 });
		expect(ears).toContain("vec3 direction=n;");
		expect(ears).not.toContain("normalMatrix*encoded");
	});
	it("switches the hat and its ornaments at the five authored color stops", () => {
		expect(
			[0, 0.19999, 0.2, 0.39999, 0.4, 0.6, 0.8, 1].map((value) =>
				hatColor({ value })
			)
		).toEqual([0, 0, 1, 1, 2, 3, 4, 4]);
		for (const value of [-1, 1.1, Number.NaN])
			expect(() => hatColor({ value })).toThrow();
		expect(WINTER_HAT.meshes.length).toBe(WINTER_HAT.nodes.length);
		expect(WINTER_HAT.projection).toBe("vertical");
	});
	it("does not select a partial package", async () => {
		expect(NEW_YEAR_LOOK.nodes.length).toBe(NEW_YEAR_LOOK.meshes.length);
		expect(NEW_YEAR_LOOK.projection).not.toBe(NEW_YEAR_LOOK.overlayProjection);
		await expect(
			festiveAssets({ profile: { ...NEW_YEAR_LOOK, materials: [] } })
		).resolves.toBeUndefined();
		await expect(
			festiveAssets({ profile: { ...NEW_YEAR_LOOK, streams: [] } })
		).resolves.toBeUndefined();
	});
});
