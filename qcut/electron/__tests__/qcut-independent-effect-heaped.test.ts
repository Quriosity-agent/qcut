// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
	orbitBindings,
	orbitLens,
	orbitSource,
} from "../qcut-independent-effect/layer-orbit.js";
import {
	isHeaped,
	stackClock,
	stackScale,
} from "../qcut-independent-effect/layer-heaped.js";
import { LAYER_HEAPED_PRESETS } from "../qcut-independent-effect/layer-heaped-presets.js";
const canvas = { width: 320, height: 180 };
const lens = orbitLens({ ...canvas, fovX: 39.5977527100237 });
describe("photo stack projection", () => {
	it("keeps mask order independent of filename order and maps size without changing the lens", () => {
		expect(isHeaped("stacked-photos")).toBe(true);
		expect(
			LAYER_HEAPED_PRESETS[0].textures.map((t) => t.name.slice(-5))
		).toEqual(["2.png", "3.png", "1.png"]);
		expect(stackScale({})).toBe(1);
		expect(stackScale({ size: 0 })).toBe(0.8);
		expect(stackScale({ size: 0.34 })).toBeCloseTo(0.902);
		expect(stackScale({ size: 1 })).toBeCloseTo(1.1);
	});
	it("projects a translated card on all three axes", () => {
		const values = stackClock({
			...lens,
			x: 106.145060982,
			y: 128.234120348,
			z: 49.2485957,
			scale: 56.499113877,
			yaw: 339.9290565,
		});
		const expected = [
			-1.07888031, 0.525058806, -5.26254225, 0.564991176, 0.94342804,
			-0.344703615, 0.193895787, 0.530678272,
		];
		for (const [index, value] of values.entries())
			expect(value).toBeCloseTo(expected[index], 5);
		expect(lens.rayScale[0]).toBeCloseTo(0.36, 6);
		expect(lens.rayScale[1]).toBeCloseTo(0.2025, 6);
	});
	it("keeps the vertical in portrait when the card turns edge-on", () => {
		const vertical = orbitLens({
			width: 1080,
			height: 1920,
			fovX: 39.5977527100237,
		});
		const [x, y, z, height, dx, dz] = stackClock({
			...vertical,
			x: 270,
			y: 270,
			z: -270,
			scale: 100,
			yaw: 90,
		});
		expect(x).toBe(0);
		expect(y).toBe(0);
		expect(z).toBeCloseTo(-1);
		expect(height).toBe(1);
		expect(dx).toBeCloseTo(0);
		expect(dz).toBeCloseTo(9 / 16);
	});
	it("does not activate a matte for a source-only plane", () => {
		const { uniforms } = orbitBindings({ layer: 0, lens, alpha: 1 });
		expect(uniforms).toMatchObject({
			u_hasBlend: 0,
			u_hasMatte: 0,
			u_alpha: 1,
		});
		const { inputs, uniforms: over } = orbitBindings({
			layer: 2,
			base: 0,
			mask: 1,
			lens,
			matteMode: 3,
			blendMode: 2,
		});
		expect(inputs).toMatchObject({
			u_baseTexure: 0,
			u_sourceTexture: 2,
			u_maskTexture: 1,
		});
		expect(over).toMatchObject({
			u_hasBlend: 1,
			u_hasMatte: 1,
			u_matteMode: 3,
			u_blendMode: 2,
		});
	});
	it("selects the depth column only on yawing planes", () => {
		const bytes = Buffer.from("uniform mat4 u_mvMat;uniform mat4 u_pMat;");
		expect(orbitSource({ bytes, translated: true, yaw: true })).toContain(
			"qClock.xyz"
		);
		expect(orbitSource({ bytes, translated: true })).not.toContain(
			"qClock.xyz"
		);
	});
});
