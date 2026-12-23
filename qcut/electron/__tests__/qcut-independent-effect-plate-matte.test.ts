// @vitest-environment node
import { describe, it, expect } from "vitest";
import { plateTransform } from "../qcut-independent-effect/plate-layout.js";
import { applyPlateMatte } from "../qcut-independent-effect/plate-matte.js";
import { createPlateSampler } from "../qcut-independent-effect/plate-sampler.js";

describe("video plate layouts", () => {
	it("anchors landscape and portrait crops to the nearest design", () => {
		const portrait = plateTransform({
			layout: "spring-water",
			width: 1080,
			height: 1920,
			zoom: 1,
			scale: 0.5,
		});
		const horizontal = plateTransform({
			layout: "spring-water",
			width: 1920,
			height: 1080,
			zoom: 1,
			scale: 0.5,
		});
		expect(portrait.step).toBeCloseTo(0.5 / 0.63);
		expect(horizontal.step).toBeCloseTo(0.5 / 0.54);
		expect(portrait.shiftY).toBeCloseTo(-298.4127, 2);
		expect(horizontal.shiftX).toBeCloseTo(414.8148, 2);
		expect(horizontal.edge).toBe("transparent");
	});
	it("clips outside the anchored plate, without clamping its last texel", () => {
		const draw = createPlateSampler({
			width: 16,
			height: 9,
			textureWidth: 32,
			textureHeight: 16,
			packed: true,
			layout: "spring-water",
		});
		const frame = draw({ yuv: new Uint8Array((32 * 16 * 3) / 2).fill(200) });
		expect(frame[3]).toBeGreaterThan(0);
		expect(frame.slice(-4)).toEqual(new Uint8Array(4));
	});
	it("wraps snowfall UVs but clamps both sides of the fractional seam", () => {
		const draw = createPlateSampler({
			width: 24,
			height: 16,
			textureWidth: 32,
			textureHeight: 16,
			packed: true,
			layout: "snowfall",
		});
		const yuv = new Uint8Array((32 * 16 * 3) / 2).fill(128);
		for (let row = 0; row < 16; row++) {
			const start = row * 32;
			yuv.fill(16, start, start + 8);
			yuv.fill(235, start + 8, start + 16);
		}
		const frame = draw({ yuv });
		// Cross-seam interpolation would produce alpha 218 and 48.
		expect(frame[14 * 4 + 3]).toBe(255);
		expect(frame[15 * 4 + 3]).toBe(0);
	});
});
describe("texture-derived alpha", () => {
	it("uses the highest channel for premultiplied overlays", () => {
		const frame = Uint8Array.of(32, 164, 78, 255, 0, 0, 0, 255);
		applyPlateMatte({ frame, width: 2, height: 1, matte: "maximum" });
		expect([...frame]).toEqual([32, 164, 78, 164, 0, 0, 0, 0]);
	});
	it("preserves mean alpha on constant fields, including a single texel", () => {
		const frame = Uint8Array.of(15, 45, 90, 255);
		applyPlateMatte({ frame, width: 1, height: 1, matte: "soft-mean" });
		expect(frame[3]).toBe(50);
	});
	it("softens dark matte pixels next to a sharp edge only", () => {
		const width = 180,
			height = 180;
		const frame = new Uint8Array(width * height * 4).fill(10);
		for (let y = 0; y < height; y++)
			frame.fill(255, (y * width + 90) * 4, (y + 1) * width * 4);
		applyPlateMatte({ frame, width, height, matte: "soft-mean" });
		expect(frame[4 * 89 + 3]).toBeLessThan(10);
		expect(frame[4 * 88 + 3]).toBe(10);
		expect(frame[4 * 90 + 3]).toBe(255);
	});
});
